import { writeBackup } from './transferCore';

export async function stageWindowsHandoff(): Promise<string | undefined> {
  const api = window.electronAPI;
  if (!api?.beginWindowsHandoff || !api.finishWindowsHandoff) return;
  const id = await api.beginWindowsHandoff();
  try {
    await writeBackup(
      'zip',
      (chunk) => api.writeBackupChunk(id, chunk),
      undefined,
      undefined,
      undefined,
      id,
    );
    await api.finishWindowsHandoff(id);
    return id;
  } catch (error) {
    await api.abortBackup(id).catch(() => {});
    throw error;
  }
}
