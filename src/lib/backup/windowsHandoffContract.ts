import { z } from 'zod';
import { notificationSchema } from '@/lib/notifications/types';

export interface WindowsHandoffBridge {
  prepareHandoffOnly?: boolean;
  beginWindowsHandoff?: () => Promise<string>;
  finishWindowsHandoff?: (id: string) => Promise<void>;
  failWindowsHandoff?: () => Promise<void>;
}

export const windowsHandoffSchema = z.object({
  id: z.uuid(),
  notifications: z.array(notificationSchema),
  updaterCursor: z
    .object({ id: z.literal('updater'), eventId: z.string() })
    .optional(),
});

export type WindowsHandoff = z.infer<typeof windowsHandoffSchema>;
