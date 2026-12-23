import {
  GameControllerIcon,
  PencilSimpleIcon,
  TimerIcon,
  TrashIcon,
  UserIcon,
} from '@phosphor-icons/react';
import { FavoriteButton } from '@/components/shared/FavoriteButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Game } from '@/lib/types';

interface GameListCardProps {
  game: Game;
  charCount: number;
  comboCount: number;
  lastModified: number;
  isMobile: boolean;
  isSelecting: boolean;
  isSelected: boolean;
  onSelect: (gameId: string) => void;
  onEdit: (game: Game) => void;
  onDelete: (game: Game) => void;
  onToggleFavorite: () => void;
}

export function GameListCard({
  game,
  charCount,
  comboCount,
  lastModified,
  isMobile,
  isSelecting,
  isSelected,
  onSelect,
  onEdit,
  onDelete,
  onToggleFavorite,
}: GameListCardProps) {
  return (
    <Card
      data-artwork-entry={game.id}
      className={`group cursor-pointer hover:shadow-lg transition-[scale,translate,box-shadow,border-color] border-2 hover:border-accent-text overflow-hidden h-[72px] !py-0 !gap-0 motion-safe:hover:scale-[1.01] motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none ${isSelected ? 'ring-2 ring-accent-text' : ''}`}
      onClick={() => onSelect(game.id)}
    >
      <CardContent
        className={`p-0 flex items-center h-full${isMobile ? ' relative' : ''}`}
      >
        {isSelecting && (
          <div className="pl-3 shrink-0">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onSelect(game.id)}
              onClick={(e) => e.stopPropagation()}
              className="w-4 h-4 accent-accent-text cursor-pointer"
            />
          </div>
        )}
        <div
          className={`flex items-center flex-1 ${isSelecting ? 'pl-2' : 'pl-4'} ${isMobile ? 'gap-2 pr-28' : 'gap-6 pr-2'}`}
          style={isMobile ? { minWidth: 0 } : undefined}
        >
          <h3 className="font-bold text-foreground text-base min-w-[120px] truncate max-w-[40vw]">
            {game.name}
          </h3>
          {!isMobile ? (
            <>
              <p className="text-sm text-muted-foreground flex items-center gap-1.5 shrink-0">
                <UserIcon className="w-3.5 h-3.5" /> {charCount} characters
              </p>
              <p className="text-sm text-muted-foreground flex items-center gap-1.5 shrink-0">
                <GameControllerIcon className="w-3.5 h-3.5" /> {comboCount}{' '}
                combos
              </p>
              <p className="text-sm text-muted-foreground flex items-center gap-1.5 shrink-0">
                <TimerIcon className="w-3.5 h-3.5" />{' '}
                {new Date(lastModified).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </>
          ) : (
            game.name.length < 16 && (
              <>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 shrink-0 max-w-[22vw] truncate">
                  <UserIcon className="w-3.5 h-3.5" /> {charCount}
                </p>
                {game.name.length < 10 && (
                  <>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 shrink-0 max-w-[22vw] truncate">
                      <GameControllerIcon className="w-3.5 h-3.5" />{' '}
                      {comboCount}
                    </p>
                    {game.name.length < 8 && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5 shrink-0 max-w-[22vw] truncate">
                        <TimerIcon className="w-3.5 h-3.5" />{' '}
                        {new Date(lastModified).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    )}
                  </>
                )}
              </>
            )
          )}
        </div>
        {!isSelecting && (
          <div
            className={`flex gap-1 pr-3 ${isMobile ? 'absolute right-2 top-1/2 -translate-y-1/2 z-10' : ''}`}
            style={
              isMobile ? { height: 'auto', background: 'none' } : undefined
            }
          >
            <FavoriteButton
              entityName={game.name}
              isFavorite={Boolean(game.favorite)}
              onToggle={onToggleFavorite}
              revealOnGroupHover={!isMobile}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Edit ${game.name}`}
              className={`h-7 w-7 text-blue-200 bg-blue-900/70 hover:text-white hover:!bg-blue-600 ${isMobile ? '' : 'opacity-0 group-hover:opacity-100 transition-opacity'}`}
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
              className={`h-7 w-7 text-red-200 bg-red-900/70 hover:text-white hover:!bg-red-600 ${isMobile ? '' : 'opacity-0 group-hover:opacity-100 transition-opacity'}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(game);
              }}
            >
              <TrashIcon className="w-4 h-4" weight="bold" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
