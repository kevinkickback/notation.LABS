"""Convert a closed notation.LABS Electron library into the native backup format."""

import contextlib
import datetime
import io
import json
import os
import re
import shutil
import stat
import sys
import tempfile
import uuid
import zipfile
from pathlib import Path

from ccl_chromium_reader.ccl_chromium_indexeddb import IndexedDb, WrappedDatabase
from ccl_chromium_reader.serialization_formats.ccl_blink_value_deserializer import BlobIndex
from ccl_chromium_reader.serialization_formats.ccl_v8_value_deserializer import Deserializer
from ccl_chromium_reader.storage_formats.ccl_leveldb import KeyState, ManifestFile, RawLevelDb

STORES = {
    'games', 'characters', 'combos', 'settings', 'demoVideos', 'mediaPayloads',
    'notifications', 'notificationCursors',
}
MAX_DB = 512 * 1024 * 1024
MAX_VIDEO_BYTES = 16 * 1024 * 1024 * 1024
MAX_RECORD = 100 * 1024 * 1024
MAX_SERIALIZED_RECORD = 512 * 1024 * 1024
DATA_FILE_PATTERN = r'([0-9]{6,})\.(log|ldb|sst)'
MANIFEST_FILE_PATTERN = r'MANIFEST-([0-9]{6,})'

# LevelDB pads file numbers to at least six digits. Use the same patterns for
# snapshot selection and the pinned decoder so it cannot skip a copied file.
RawLevelDb.DATA_FILE_PATTERN = DATA_FILE_PATTERN + '$'
ManifestFile.MANIFEST_FILENAME_PATTERN = MANIFEST_FILE_PATTERN + '$'


def check_path(path, directory=False):
    info = path.lstat()
    kind = stat.S_ISDIR if directory else stat.S_ISREG
    if not kind(info.st_mode) or getattr(info, 'st_file_attributes', 0) & 0x400:
        raise ValueError('The Electron profile contains an unsupported file or link.')
    if hasattr(os, 'getuid') and info.st_uid != os.getuid():
        raise ValueError('The Electron profile belongs to another user.')
    return info


@contextlib.contextmanager
def hold_database(source):
    lock = source / 'LOCK'
    check_path(lock)
    # On Windows Chromium holds this file exclusively. On Unix it uses a POSIX
    # record lock, which must be acquired before opening the live database.
    with lock.open('r+b') as handle:
        if os.name == 'nt':
            import msvcrt
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.lockf(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def copy_database(source, target):
    current = source / 'CURRENT'
    if check_path(current).st_size > 128:
        raise ValueError('Invalid Electron database pointer.')
    manifest = current.read_text(encoding='ascii').strip()
    if not re.fullmatch(MANIFEST_FILE_PATTERN, manifest):
        raise ValueError('Invalid Electron database manifest.')

    remaining = MAX_DB

    def copy(name, expected=None):
        path = source / name
        size = check_path(path).st_size
        nonlocal remaining
        remaining -= size
        if remaining < 0 or (expected is not None and size != expected):
            raise ValueError('The active Electron database exceeds its size limit or is incomplete.')
        shutil.copyfile(path, target / name, follow_symlinks=False)

    copy(manifest)
    tables = {}
    log = prior = None
    reader = ManifestFile(target / manifest)
    try:
        for edit in reader:
            if edit.log_number is not None:
                log = edit.log_number
            if edit.prev_log_number is not None:
                prior = edit.prev_log_number
            for table in edit.deleted_files:
                tables.pop((table.level, table.file_no), None)
            for table in edit.new_files:
                tables[table.level, table.file_no] = table.file_size
        if reader.damage or log is None:
            raise ValueError('The Electron database manifest is incomplete.')
    finally:
        reader.close()
    active = {number: size for (_, number), size in tables.items()}
    if len(active) != len(tables):
        raise ValueError('The active Electron database tables are ambiguous.')
    logs = {number for number in (log, prior) if number}
    for index, entry in enumerate(source.iterdir()):
        if index >= 8192:
            raise ValueError('The Electron database has too many files.')
        match = re.fullmatch(DATA_FILE_PATTERN, entry.name)
        if not match:
            continue
        number = int(match[1])
        if match[2] == 'log' and (number >= log or number == prior):
            copy(entry.name)
            logs.discard(number)
        elif match[2] in ('ldb', 'sst') and number in active:
            copy(entry.name, active.pop(number))
    if active or logs:
        raise ValueError('The Electron database is missing active files.')


class LiveDatabase(IndexedDb):
    def _cache_records(self):
        records = {}
        for row in self._db.iterate_records_raw():
            previous = records.get(row.user_key)
            if previous is None or previous.seq < row.seq:
                records[row.user_key] = row
        if self._db.damage:
            raise ValueError('The Electron database is damaged.')
        self._fetched_records = [r for r in records.values() if r.state == KeyState.Live]

    def read_store(self, db_id, store_id, name):
        # The pinned decoder can skip a live row with missing external metadata.
        prefix = self.make_prefix(db_id, store_id, 1)
        expected = sum(row.user_key.startswith(prefix) for row in self._fetched_records)
        decoded = list(self.iterate_records(db_id, store_id))
        if len(decoded) != expected:
            raise ValueError(f'The Electron library contains unreadable records in {name}.')
        return decoded

    def get_blob(self, db_id, store_id, raw_key, file_index):
        info = self.get_blob_info(db_id, store_id, raw_key, file_index)
        path = self._blob_dir
        for component in (f'{db_id:x}', f'{info.blob_number >> 8:02x}'):
            path = path / component
            check_path(path, directory=True)
        path = path / f'{info.blob_number:x}'
        size = check_path(path).st_size
        # The decoder reads a wrapped IndexedDB object in one allocation.
        if size > MAX_SERIALIZED_RECORD or size != info.size:
            raise ValueError('An IndexedDB record is incomplete or too large.')
        return path.open('rb')

    def open_video(self, row, index):
        info = row.resolve_blob_index(index)
        path = self._blob_dir
        for component in (f'{row.db_id:x}', f'{info.blob_number >> 8:02x}'):
            path = path / component
            check_path(path, directory=True)
        path = path / f'{info.blob_number:x}'
        size = check_path(path).st_size
        if size != info.size or size > MAX_VIDEO_BYTES:
            raise ValueError('An Electron demo video is incomplete or too large.')
        return path.open('rb'), size


def json_value(value):
    if value is Deserializer.Undefined:
        return None
    if isinstance(value, dict):
        result = {}
        seen_keys = set()
        for key, item in value.items():
            # V8 can serialize a JavaScript object's array-index properties as
            # integers, even though JSON represents those properties as strings.
            if type(key) is int and 0 <= key < 2**32 - 1:
                key = str(key)
            if not isinstance(key, str):
                raise ValueError('An Electron record contains an unsupported key.')
            if key in seen_keys:
                raise ValueError('An Electron record contains duplicate property keys.')
            seen_keys.add(key)
            if item is not Deserializer.Undefined:
                result[key] = json_value(item)
        return result
    if isinstance(value, list):
        return [json_value(item) for item in value]
    return value


def encode(value):
    result = json.dumps(json_value(value), ensure_ascii=True, allow_nan=False,
                        separators=(',', ':')).encode('ascii')
    if len(result) > MAX_RECORD:
        raise ValueError('An Electron record exceeds the backup format limit.')
    return result


def rows(database):
    result = {name: [] for name in STORES}
    matches = [entry for entry in database.global_metadata.db_ids
               if entry.name == 'FightingGameComboTracker' and entry.origin == 'file__0@1']
    if not matches:
        return result
    if len(matches) != 1:
        raise ValueError('The Electron library is ambiguous.')
    source = matches[0]
    seen = set()
    for store in WrappedDatabase(database, source):
        if store.name not in STORES:
            continue
        if store.name in seen:
            raise ValueError('The Electron database has duplicate stores.')
        seen.add(store.name)
        result[store.name] = database.read_store(source.dbid_no, store.object_store_id, store.name)
    if not {'games', 'characters', 'combos', 'settings'} <= seen:
        raise ValueError('The Electron library is missing required stores.')
    return result


def write_archive(database, output):
    records = rows(database)
    kinds = {'games': 'games', 'characters': 'characters', 'combos': 'combos',
             'videos': 'demoVideos'}
    cursor = next((row.value for row in records['notificationCursors']
                   if row.key.value == 'updater'), None)
    settings = next((row.value for row in records['settings'] if row.key.value == 1), None)
    handoff = {'id': str(uuid.uuid4()),
               'notifications': [row.value for row in records['notifications']]}
    if cursor is not None:
        handoff['updaterCursor'] = cursor
    manifest = {'version': 4, 'exported': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                'counts': {kind: len(records[store]) for kind, store in kinds.items()},
                'windowsHandoff': handoff}
    if settings is not None:
        manifest['settings'] = settings
    media = {row.key.value: row for row in records['mediaPayloads']}
    headers = []
    with zipfile.ZipFile(output, 'x', allowZip64=True) as archive:
        archive.writestr('backup.json', encode(manifest))
        for index, row in enumerate(records['demoVideos']):
            video = row.value
            payload = media[video['payloadId']] if 'payloadId' in video else row
            data = payload.value['data']
            path = f'videos/v-{index}.bin'
            if isinstance(data, bytes):
                stream, size = io.BytesIO(data), len(data)
            elif isinstance(data, BlobIndex):
                stream, size = database.open_video(payload, data)
            else:
                raise ValueError('An Electron demo video has an unsupported format.')
            with stream, archive.open(path, 'w', force_zip64=True) as target:
                shutil.copyfileobj(stream, target, length=256 * 1024)
            header = {key: video[key] for key in ('id', 'fileName', 'mimeType')}
            headers.append({**header, 'path': path, 'size': size})
        for kind, store in kinds.items():
            values = headers if kind == 'videos' else (row.value for row in records[store])
            with archive.open(f'{kind}.ndjson', 'w', force_zip64=True) as target:
                for value in values:
                    target.write(encode(value) + b'\n')


def main(source, output):
    for path in (source, source.parent, source.parent.parent):
        check_path(path, directory=True)
    blobs = source.with_suffix('.blob')
    if blobs.exists() or blobs.is_symlink():
        check_path(blobs, directory=True)
    # Keep the source locked through blob copying. All writes are to private
    # temporary files; the app's existing backup importer commits the library.
    with hold_database(source), tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        snapshot = Path(temporary)
        copy_database(source, snapshot)
        with LiveDatabase(snapshot, blobs) as database:
            write_archive(database, output)
            return 0


if __name__ == '__main__':
    try:
        sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2])))
    except (OSError, ValueError, KeyError, TypeError, RecursionError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
