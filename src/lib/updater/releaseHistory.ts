import { lte, rcompare, valid } from 'semver';

export interface ReleaseHistoryEntry {
  version: string;
  notes: string;
}

const files = import.meta.glob<string>('/changelogs/v*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export function getBundledReleaseHistory(
  installedVersion: string,
): ReleaseHistoryEntry[] {
  return Object.entries(files)
    .flatMap(([path, notes]) => {
      const version = valid(path.slice('/changelogs/v'.length, -'.md'.length));
      return version && lte(version, installedVersion)
        ? [{ version, notes }]
        : [];
    })
    .sort((left, right) => rcompare(left.version, right.version));
}
