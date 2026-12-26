import type { UpdaterBridge } from '@/lib/updater/ipcContract';
import type { BackupBridge } from '@/lib/backup/exportContract';
import type { WindowsHandoffBridge } from '@/lib/backup/windowsHandoffContract';

declare global {
  interface Window {
    electronAPI: UpdaterBridge &
      BackupBridge &
      WindowsHandoffBridge & {
        platform: string;
        versions: {
          electron: string;
          chrome: string;
          node: string;
        };
      };
  }
}
