import { ArrowSquareOutIcon, CircleNotchIcon } from '@phosphor-icons/react';
import Markdown from 'react-markdown';

export function ReleaseNotes({
  version,
  changelog,
  loading = false,
}: {
  version: string;
  changelog: string | null;
  loading?: boolean;
}) {
  return (
    <div aria-busy={loading} className="min-w-0 [overflow-wrap:anywhere]">
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <CircleNotchIcon className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : changelog ? (
        <div className="prose prose-sm dark:prose-invert max-w-none text-sm [&_h1]:text-base [&_h1]:font-bold [&_h1]:mt-3 [&_h1]:mb-2 [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_p]:text-muted-foreground [&_p]:my-1 [&_li]:text-muted-foreground [&_ul]:my-1 [&_ol]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:text-foreground [&_code]:text-xs [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded">
          <Markdown
            allowedElements={[
              'p',
              'ul',
              'ol',
              'li',
              'h1',
              'h2',
              'h3',
              'strong',
              'em',
              'code',
              'a',
              'br',
              'blockquote',
              'pre',
            ]}
            unwrapDisallowed
          >
            {changelog}
          </Markdown>
        </div>
      ) : (
        <div className="text-sm text-muted-foreground space-y-2">
          <p>No changelog available for this release.</p>
          <a
            href={`https://github.com/kevinkickback/notation.LABS/releases/tag/v${version}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-accent-text hover:underline"
          >
            View release on GitHub <ArrowSquareOutIcon size={14} />
          </a>
        </div>
      )}
    </div>
  );
}
