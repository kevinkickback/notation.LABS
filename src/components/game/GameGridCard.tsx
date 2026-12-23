import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { FavoriteButton } from '@/components/shared/FavoriteButton';
import { GridCardArtwork } from '@/components/shared/GridCardArtwork';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Game } from '@/lib/types';

interface GameGridCardProps {
  game: Game;
  charCount: number;
  isMobile: boolean;
  isSelecting: boolean;
  isSelected: boolean;
  onSelect: (gameId: string) => void;
  onEdit: (game: Game) => void;
  onDelete: (game: Game) => void;
  onToggleFavorite: () => void;
}

export function GameGridCard({
  game,
  charCount,
  isMobile,
  isSelecting,
  isSelected,
  onSelect,
  onEdit,
  onDelete,
  onToggleFavorite,
}: GameGridCardProps) {
  return (
    <Card
      data-artwork-entry={game.id}
      data-card-orientation="portrait"
      className={`group @container relative cursor-pointer overflow-hidden border border-border bg-card !py-0 !gap-0 transition-[border-color,box-shadow,scale] hover:border-accent-text hover:shadow-lg motion-safe:hover:scale-[1.03] motion-reduce:transition-none aspect-[3/4] ${isSelected ? 'ring-2 ring-accent-text' : ''}`}
      onClick={() => onSelect(game.id)}
    >
      {isSelecting && (
        <div className="absolute top-2 left-2 z-30">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onSelect(game.id)}
            onClick={(e) => e.stopPropagation()}
            className="w-4 h-4 accent-accent-text cursor-pointer"
          />
        </div>
      )}
      {!isSelecting && (
        <div className="absolute top-1.5 left-1.5 z-30">
          <FavoriteButton
            entityName={game.name}
            isFavorite={Boolean(game.favorite)}
            onToggle={onToggleFavorite}
            revealOnGroupHover={!isMobile}
          />
        </div>
      )}
      <GridCardArtwork
        name={game.name}
        src={game.logoImage}
        frameAspect={3 / 4}
        fit={game.coverFit}
        zoom={game.coverZoom}
        focalX={game.coverPanX}
        focalY={game.coverPanY}
      />
      <CardContent className="grid-card-caption absolute inset-x-0 bottom-0 z-10 border-t border-border px-2.5 py-2 @min-[180px]:px-3">
        <h3 className="line-clamp-2 text-sm leading-tight font-bold break-words @min-[180px]:text-base">
          {game.name}
        </h3>
        <p className="mt-1 text-xs leading-tight text-muted-foreground">
          {charCount} {charCount === 1 ? 'character' : 'characters'}
        </p>
      </CardContent>
      {!isSelecting && (
        <div
          className={`absolute top-1.5 right-1.5 flex gap-1 transition-opacity z-20 ${isMobile ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Edit ${game.name}`}
            className="h-7 w-7 border border-border bg-card text-foreground hover:bg-accent cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(game);
            }}
          >
            <PencilSimpleIcon className="w-4 h-4" weight="bold" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Delete ${game.name}`}
            className="h-7 w-7 border border-border bg-card text-destructive hover:bg-accent cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(game);
            }}
          >
            <TrashIcon className="w-4 h-4" weight="bold" />
          </Button>
        </div>
      )}
    </Card>
  );
}
