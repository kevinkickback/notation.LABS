// @vitest-environment node
import 'fake-indexeddb/auto';
import { invoke } from '@tauri-apps/api/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanupMigratedElectron } from '@/lib/backup/restoreWindowsHandoff';
import { writeBackup } from '@/lib/backup/transferCore';
import { DEFAULT_SETTINGS } from '@/lib/defaults';
import { ExistingDesktopLibraryError } from '@/lib/storage/backupImportShared';
import type { DemoVideo } from '@/lib/storage/database';
import { db, indexedDbStorage } from '@/lib/storage/indexedDbStorage';
import { importZipBackup } from '@/lib/storage/zipImport';
import { createBackupZip } from '../../helpers/zip';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const snapshotId = 'dd0bb355-8f66-420f-bba5-895112455ca6';
const clear = () => Promise.all(db.tables.map((table) => table.clear()));
beforeEach(clear);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function makeArchive() {
  const gameId = await indexedDbStorage.games.add({ name: 'Electron game', buttonLayout: ['A'] });
  await db.settings.put({ ...DEFAULT_SETTINGS, id: 1, accentColor: '#456789' });
  await db.notifications.put({ id: 'notice', type: 'info', message: 'Old notice', createdAt: 1, read: true });
  await db.notificationCursors.put({ id: 'updater', eventId: 'electron-update' });
  // Older buffers and unreferenced videos are part of the full desktop profile.
  const legacyVideo: DemoVideo = { id: 'old-video', fileName: 'old.mp4', mimeType: 'video/mp4', data: Uint8Array.of(14, 25).buffer };
  await db.demoVideos.add(legacyVideo);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  await writeBackup('zip', async (part) => { chunks.push(new Uint8Array(part)); }, undefined, undefined, undefined, snapshotId);
  await clear();
  return { archive: new Blob(chunks), gameId };
}

const restore = (archive: Blob) => importZipBackup(archive, true, true, undefined, undefined, true);

it('only asks Debian to remove Electron once the migration receipt is committed', async () => {
  vi.stubGlobal('navigator', { userAgent: 'Linux' });
  const { archive } = await makeArchive();
  await cleanupMigratedElectron();
  expect(invoke).not.toHaveBeenCalled();

  await restore(archive);
  await cleanupMigratedElectron();
  expect(invoke).toHaveBeenCalledExactlyOnceWith('cleanup_migrated_electron');
});

it('writes a snapshot for the packaged macOS receiver', async ({ skip }) => {
  const path = process.env.NOTATION_MACOS_REHEARSAL_ARCHIVE;
  if (!path) return skip();
  const { writeFile } = await import('node:fs/promises');
  const { archive } = await makeArchive();
  await writeFile(path, new Uint8Array(await archive.arrayBuffer()));
});

it('restores a complete profile and keeps Tauri edits when the transfer is retried', async () => {
  const { archive, gameId } = await makeArchive();
  await restore(archive);
  expect(await db.desktopHandoffs.get('electron')).toEqual({ id: 'electron', snapshotId });
  expect(await db.settings.get(1)).toMatchObject({ accentColor: '#456789' });
  expect(await db.notifications.get('notice')).toMatchObject({ message: 'Old notice', read: true });
  expect(await db.notificationCursors.get('updater')).toMatchObject({ eventId: 'electron-update' });
  const video = await indexedDbStorage.demoVideos.get('old-video');
  expect(new Uint8Array(await (video?.data as Blob).arrayBuffer())).toEqual(Uint8Array.of(14, 25));
  await db.games.update(gameId, { name: 'Edited in Tauri' });
  await restore(archive);
  expect(await db.games.toArray()).toEqual([expect.objectContaining({ id: gameId, name: 'Edited in Tauri' })]);
  expect(await db.mediaPayloads.count()).toBe(1);
});

it('keeps an existing destination intact and leaves no receipt or staging residue', async () => {
  const { archive } = await makeArchive();
  await db.settings.put({ ...DEFAULT_SETTINGS, id: 1, accentColor: '#abcdef' });
  await expect(restore(archive)).rejects.toBeInstanceOf(ExistingDesktopLibraryError);
  expect(await db.settings.get(1)).toMatchObject({ accentColor: '#abcdef' });
  expect(await db.games.count()).toBe(0);
  expect(await db.desktopHandoffs.count()).toBe(0);
  expect(await db.backupSessions.count()).toBe(0);
  expect(await db.mediaPayloads.count()).toBe(0);
});

it('leaves the native library empty when the snapshot belongs to another update', async () => {
  const { archive } = await makeArchive();
  await expect(
    importZipBackup(archive, true, true, undefined, undefined, 'a different snapshot'),
  ).rejects.toThrow('belongs to a different update');
  expect(await db.games.count()).toBe(0);
  expect(await db.desktopHandoffs.count()).toBe(0);
  expect(await db.backupSessions.count()).toBe(0);
  expect(await db.mediaPayloads.count()).toBe(0);
});

it('applies library defaults and corrects a legacy artwork label from the offline reader', async () => {
  const image = 'iVBORw0KGgo=';
  const game = {
    id: 'electron',
    name: 'Electron',
    inputType: 'button-numbers',
    buttonLayout: ['1'],
    logoImage: `data:image/jpeg;base64,${image}`,
    createdAt: 1,
    updatedAt: 1,
  };
  const bytes = await createBackupZip({
    version: 4,
    exported: '2026-12-23',
    counts: { games: 1, characters: 0, combos: 0, videos: 0 },
    windowsHandoff: { id: snapshotId, notifications: [] },
    settings: { colorTheme: 'light', notesDefaultOpen: true },
  }, {
    'games.ndjson': new TextEncoder().encode(JSON.stringify(game) + '\n'),
    'characters.ndjson': new Uint8Array(),
    'combos.ndjson': new Uint8Array(),
    'videos.ndjson': new Uint8Array(),
  });
  await restore(new Blob([bytes]));
  expect(await db.games.get(game.id)).toMatchObject({
    notationProfile: 'tekken',
    logoImage: `data:image/png;base64,${image}`,
  });
  expect(await db.settings.get(1)).toMatchObject({
    colorTheme: 'light',
    videoPlayerSize: DEFAULT_SETTINGS.videoPlayerSize,
    notebookOpenPages: [game.id],
  });
});
