export const nativeFeed: string;
export const publicKeyFile: string;
export function isStableVersion(version: unknown): version is string;
export function releaseKey(): string;
export function writeTransitionUpdateMetadata(
  directory: string,
  version: string,
): Promise<void>;
export function assembleRelease(options: {
  version: string;
  transition?: boolean;
  publicKey: string;
  native: string;
  output: string;
  notes?: string;
  verifySignature: (file: string, signature: string) => void | Promise<void>;
}): Promise<string[]>;
