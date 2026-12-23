import { MagnifyingGlassIcon, SpinnerGapIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCachedSearch } from '@/hooks/useCachedSearch';
import { useMediaRequest } from '@/hooks/useMediaRequest';
import { notify } from '@/lib/notifications';
import {
  downloadIgdbCover,
  getIgdbCoverUrl,
  searchIgdbGames,
} from '@/lib/providers/igdbProvider';
import type { IGDBSearchResult } from '@/lib/types';

const getSearchErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Search failed';

interface CoverSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultQuery: string;
  onCoverSelect: (base64: string) => void;
}

export function CoverSearchDialog({
  open,
  onOpenChange,
  defaultQuery,
  onCoverSelect,
}: CoverSearchDialogProps) {
  const { pending: downloading, run } = useMediaRequest(open, defaultQuery);
  const {
    query: searchQuery,
    setQuery: setSearchQuery,
    results,
    loading,
    error,
    hasSearched,
    runDebouncedSearch,
  } = useCachedSearch<IGDBSearchResult>({
    open,
    initialQuery: defaultQuery,
    search: searchIgdbGames,
    getErrorMessage: getSearchErrorMessage,
    debounceMs: 300,
  });
  const thumbnails = useMemo(() => {
    const urls: Record<string, string> = {};
    for (const result of results) {
      if (result.coverImageId) {
        urls[result.coverImageId] = getIgdbCoverUrl(
          result.coverImageId,
          't_cover_big',
        );
      }
    }
    return urls;
  }, [results]);

  const handleCoverSelect = async (result: IGDBSearchResult) => {
    if (!result.coverImageId || downloading) return;
    const imageId = result.coverImageId;
    await run(imageId, (signal) => downloadIgdbCover(imageId, signal), {
      onSuccess: (dataUrl) => {
        if (dataUrl) onCoverSelect(dataUrl);
        else notify.error('Failed to download cover (no available sizes)');
      },
      onError: () => notify.error('Failed to download cover'),
    });
  };

  const formatYear = (timestamp: number | null) => {
    if (!timestamp) return null;
    return new Date(timestamp * 1000).getFullYear();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        className="search-dialog max-w-[691px] flex flex-col overflow-hidden"
      >
        <DialogHeader>
          <DialogTitle accented>Search Game Covers</DialogTitle>
          <DialogDescription>
            Choose an image to preview it in the editor before saving.
          </DialogDescription>
        </DialogHeader>

        <div className="dialog-search-toolbar">
          <Input
            placeholder="Search for a game..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runDebouncedSearch()}
            aria-label="Game search query"
          />
          <Button
            aria-label="Search covers"
            onClick={() => runDebouncedSearch()}
            disabled={loading || !searchQuery.trim()}
          >
            <MagnifyingGlassIcon className="w-4 h-4" />
            Search
          </Button>
        </div>

        <DialogBody>
          {loading && (
            <div className="flex items-center justify-center py-12">
              <SpinnerGapIcon className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          )}

          {error && (
            <div className="text-center py-12 text-sm text-destructive">
              <p>{error}</p>
              <p className="text-muted-foreground mt-1">
                Try a different search term or check your connection.
              </p>
            </div>
          )}

          {!loading && !error && hasSearched && results.length === 0 && (
            <div className="text-center py-12 text-sm text-muted-foreground">
              <p>No covers found</p>
              <p className="mt-1">Try different search terms</p>
            </div>
          )}

          {!loading && !error && !hasSearched && (
            <div className="text-center py-12 text-sm text-muted-foreground">
              Search for a game to find cover art
            </div>
          )}

          {!loading && results.length > 0 && (
            <div className="dialog-image-results">
              {results.map((result) => {
                const thumb = result.coverImageId
                  ? thumbnails[result.coverImageId]
                  : null;
                const isDownloading =
                  Boolean(downloading) && downloading === result.coverImageId;
                const year = formatYear(result.firstReleaseDate);

                return (
                  <button
                    key={result.igdbId || result.coverImageId || result.name}
                    type="button"
                    className="relative rounded-lg border-2 border-border bg-muted overflow-hidden text-left transition-colors hover:border-accent-text focus-visible:border-accent-text focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    onClick={() => handleCoverSelect(result)}
                    disabled={!result.coverImageId || !!downloading}
                    aria-label={`Select cover for ${result.name}`}
                  >
                    <div className="aspect-[90/128] w-full flex items-center justify-center bg-muted">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={result.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-8 h-8 flex items-center justify-center text-muted-foreground bg-gray-200 rounded">
                          ?
                        </div>
                      )}
                      {isDownloading && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                          <SpinnerGapIcon className="w-6 h-6 animate-spin text-white" />
                        </div>
                      )}
                    </div>
                    <div className="p-1.5">
                      <p className="text-xs font-medium leading-tight line-clamp-2">
                        {result.name}
                      </p>
                      {year && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {year}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <span className="dialog-footer-detail">
            {hasSearched ? `${results.length} results · ` : ''}IGDB
          </span>
          <Button
            variant="outline"
            data-dialog-dismiss
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
