export const nativeFeed: string;
export const releaseSuffixes: {
  windows: string;
  windowsPortable: string;
  appImage: string;
  deb: string;
  macInstaller: string;
  macUpdate: string;
};
export function isStableVersion(version: unknown): version is string;
export function releaseKey(): string;
export function writeTransitionUpdateMetadata(
  directory: string,
  version: string,
): Promise<void>;
export function assembleRelease(options: {
  version: string;
  transition?: boolean;
  native: string;
  output: string;
  notes?: string;
  verifySignature: (file: string, signature: string) => void | Promise<void>;
}): Promise<string[]>;
