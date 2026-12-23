import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { FavoriteButton } from '@/components/shared/FavoriteButton';
import { GridCardArtwork } from '@/components/shared/GridCardArtwork';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Character } from '@/lib/types';

interface CharacterGridCardProps {
  character: Character;
  comboCount: number;
  isMobile: boolean;
  isSelecting: boolean;
  isSelected: boolean;
  orientation: 'landscape' | 'portrait';
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
}

export function CharacterGridCard({
  character,
  comboCount,
  isMobile,
  isSelecting,
  isSelected,
  orientation,
  onSelect,
  onEdit,
  onDelete,
  onToggleFavorite,
}: CharacterGridCardProps) {
  return (
    <Card
      data-artwork-entry={character.id}
      data-card-orientation={orientation}
      className={`group @container relative cursor-pointer overflow-hidden border border-border bg-card !py-0 !gap-0 transition-[border-color,box-shadow,scale] hover:border-accent-text hover:shadow-lg motion-safe:hover:scale-[1.03] motion-reduce:transition-none ${orientation === 'portrait' ? 'aspect-[3/4]' : 'aspect-[4/3]'} ${isSelected ? 'ring-2 ring-accent-text' : ''}`}
      onClick={onSelect}
    >
      {isSelecting && (
        <div className="absolute top-2 left-2 z-30">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onSelect}
            onClick={(e) => e.stopPropagation()}
            className="w-4 h-4 accent-accent-text cursor-pointer"
          />
        </div>
      )}
      {!isSelecting && (
        <div className="absolute top-1.5 left-1.5 z-30">
          <FavoriteButton
            entityName={character.name}
            isFavorite={Boolean(character.favorite)}
            onToggle={onToggleFavorite}
            revealOnGroupHover={!isMobile}
          />
        </div>
      )}
      <GridCardArtwork
        name={character.name}
        src={character.portraitImage}
        frameAspect={orientation === 'portrait' ? 3 / 4 : 4 / 3}
        fit={character.portraitFit}
        zoom={character.portraitZoom}
        focalX={character.portraitPanX}
        focalY={character.portraitPanY}
      />
      <CardContent className="grid-card-caption absolute inset-x-0 bottom-0 z-10 border-t border-border px-2.5 py-2 @min-[180px]:px-3">
        <h3 className="line-clamp-2 text-sm leading-tight font-bold break-words @min-[180px]:text-base">
          {character.name}
        </h3>
        <p className="mt-1 text-xs leading-tight text-muted-foreground">
          {comboCount} {comboCount === 1 ? 'combo' : 'combos'}
        </p>
      </CardContent>
      {!isSelecting && (
        <div
          className={`absolute top-1.5 right-1.5 flex gap-1 transition-opacity z-20 ${isMobile ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Edit ${character.name}`}
            className="h-7 w-7 border border-border bg-card text-foreground hover:bg-accent cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
          >
            <PencilSimpleIcon className="w-4 h-4" weight="bold" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Delete ${character.name}`}
            className="h-7 w-7 border border-border bg-card text-destructive hover:bg-accent cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            <TrashIcon className="w-4 h-4" weight="bold" />
          </Button>
        </div>
      )}
    </Card>
  );
}
