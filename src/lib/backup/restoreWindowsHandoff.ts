import { invoke } from '@tauri-apps/api/core';
import { Reader } from '@zip.js/zip.js/lib/zip-core-native.js';
import {
  ExistingDesktopLibraryError,
  hasExistingDesktopLibrary,
} from '@/lib/storage/backupImportShared';
import { db } from '@/lib/storage/database';
import { importZipBackup } from '@/lib/storage/zipImport';
import { assertSafeSize, BACKUP_DIRECTORY_BYTES } from './capabilities';

const temporaryArchive = 'electron-handoff.part';
const chunkSize = 1024 * 1024;
const useNativeReader = /Linux|Macintosh/i.test(navigator.userAgent);

async function readChunk(offset: number, length: number) {
  const chunk = await invoke<ArrayBuffer | number[]>('read_windows_handoff', {
    offset,
    length,
  });
  const bytes =
    chunk instanceof ArrayBuffer
      ? new Uint8Array(chunk)
      : Uint8Array.from(chunk);
  if (bytes.byteLength !== length)
    throw new Error('Incomplete library transfer');
  return bytes;
}

class DesktopArchiveReader extends Reader<number> {
  constructor(size: number) {
    super(size);
    this.size = size;
  }

  async readUint8Array(offset: number, length: number) {
    assertSafeSize(offset);
    assertSafeSize(length);
    if (length > BACKUP_DIRECTORY_BYTES)
      throw new Error('Backup zip directory exceeds its memory budget');
    const size = Math.min(length, Math.max(0, this.size - offset));
    const result = new Uint8Array(size);
    for (let start = 0; start < size; start += chunkSize) {
      result.set(
        await readChunk(offset + start, Math.min(chunkSize, size - start)),
        start,
      );
    }
    return result;
  }
}

export async function verifyDesktopTransition() {
  const expected = await invoke<string | null>(
    'desktop_transition_verification',
  );
  if (expected === null) return false;
  let success = false;
  let detail: string | undefined;
  try {
    await restoreDesktopHandoff(() => {}, expected || undefined);
    const receipt = await db.desktopHandoffs.get('electron');
    success = !!receipt && (!expected || receipt.snapshotId === expected);
    if (!success) detail = 'No committed Electron transfer was found';
  } catch (error) {
    console.error('Desktop transition verification', error);
    detail = String(error);
  }
  await invoke('finish_desktop_transition_verification', {
    success,
    error: detail,
  });
  return !useNativeReader || !success;
}

export async function cleanupMigratedElectron() {
  if (
    /Linux/i.test(navigator.userAgent) &&
    (await db.desktopHandoffs.get('electron'))
  ) {
    await invoke('cleanup_migrated_electron');
  }
}

export function restoreDesktopHandoff(
  reportProgress: (message: string) => void,
  expected?: string,
) {
  const restore = async () => {
    if (await db.desktopHandoffs.get('electron')) {
      await navigator.storage
        ?.getDirectory?.()
        .then((directory) => directory.removeEntry(temporaryArchive))
        .catch(() => {});
      return;
    }
    if (await hasExistingDesktopLibrary()) return;
    reportProgress('Reading your Electron library…');
    const size = await invoke<number | null>('open_windows_handoff');
    if (size === null) return;

    let directory: FileSystemDirectoryHandle | undefined;
    try {
      if (await hasExistingDesktopLibrary())
        throw new ExistingDesktopLibraryError(
          'A library already exists in Tauri',
        );
      if (useNativeReader) {
        await importZipBackup(
          new DesktopArchiveReader(size),
          true,
          true,
          undefined,
          undefined,
          expected ?? true,
        );
        return;
      }
      directory = await navigator.storage.getDirectory();
      const temporary = await directory.getFileHandle(temporaryArchive, {
        create: true,
      });
      const stream = await temporary.createWritable();
      try {
        for (let offset = 0; offset < size; offset += chunkSize) {
          const length = Math.min(chunkSize, size - offset);
          await stream.write(await readChunk(offset, length));
        }
        await stream.close();
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
      await importZipBackup(
        await temporary.getFile(),
        true,
        true,
        (progress) => {
          if (progress.phase === 'videos' && progress.total)
            reportProgress(
              `Restoring demo video ${progress.current} of ${progress.total}…`,
            );
          if (progress.phase === 'committing')
            reportProgress('Saving your library…');
        },
        undefined,
        true,
      );
    } finally {
      await invoke('close_windows_handoff').catch(console.error);
      await directory?.removeEntry(temporaryArchive).catch(() => {});
    }
  };
  return navigator.locks
    ? navigator.locks.request('notation-labs-desktop-handoff', restore)
    : restore();
}
