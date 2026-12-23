import { ArrowLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useLayoutEffect, useState } from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/lib/store';
import type { Character, Game } from '@/lib/types';
import { cn } from '@/lib/utils';

interface BreadcrumbBarProps {
  selectedGame?: Game;
  selectedCharacter?: Character;
  onBackFromSettings?: () => void;
}

const crumbMotion =
  'data-[visible=false]:opacity-0 motion-safe:data-[visible=false]:-translate-x-1 motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out';

export function BreadcrumbBar({
  selectedGame,
  selectedCharacter,
  onBackFromSettings,
}: BreadcrumbBarProps) {
  const { setSelectedGame, setSelectedCharacter } = useAppStore();
  const gameName = selectedGame?.name;
  const hasGame = selectedGame !== undefined;
  const expanded = hasGame || onBackFromSettings !== undefined;
  const characterName = selectedCharacter?.name;
  const hasCharacter = hasGame && selectedCharacter !== undefined;
  const [lastGameName, setLastGameName] = useState(gameName);
  const [lastCharacterName, setLastCharacterName] = useState(characterName);

  // Keep the outgoing name in place while it fades out.
  useLayoutEffect(() => {
    if (gameName !== undefined) setLastGameName(gameName);
    if (characterName !== undefined) setLastCharacterName(characterName);
  }, [gameName, characterName]);

  // Navigation describes the displayed page, including while a new page loads.
  const handleBack = () => {
    if (selectedCharacter) {
      setSelectedCharacter(null);
    } else {
      setSelectedGame(null);
    }
  };

  return (
    <div
      className="grid grid-rows-[0fr] data-[expanded=true]:grid-rows-[1fr] motion-safe:transition-[grid-template-rows] motion-safe:duration-[360ms] motion-safe:ease-out"
      data-breadcrumb-bar
      data-expanded={expanded}
      aria-hidden={!expanded || undefined}
      inert={!expanded}
    >
      <div className="min-h-0 overflow-hidden">
        <Breadcrumb className="border-b border-border bg-card/50 backdrop-blur-sm">
          {onBackFromSettings ? (
            <div className="container mx-auto flex h-12 w-full items-center gap-2 px-2">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Back"
                onClick={onBackFromSettings}
              >
                <ArrowLeftIcon className="size-5" />
              </Button>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbPage>Settings</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </div>
          ) : (
            <div className="container mx-auto flex h-12 w-full min-w-0 items-center gap-2 px-2">
              <div
                aria-hidden={!hasGame || undefined}
                className={cn('size-8 shrink-0', crumbMotion)}
                data-visible={hasGame}
                inert={!hasGame}
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={handleBack}
                  aria-label="Back"
                >
                  <ArrowLeftIcon className="size-5" />
                </Button>
              </div>
              <BreadcrumbList className="min-w-0 flex-nowrap gap-1">
                <BreadcrumbItem className="shrink-0">
                  <button
                    type="button"
                    className="text-foreground enabled:cursor-pointer enabled:hover:underline"
                    disabled={!hasGame}
                    onClick={() => setSelectedGame(null)}
                  >
                    Games
                  </button>
                </BreadcrumbItem>
                <BreadcrumbSeparator
                  className={cn('shrink-0', crumbMotion)}
                  data-visible={hasGame}
                />
                <BreadcrumbItem
                  aria-hidden={!hasGame || undefined}
                  className={cn('min-w-0', crumbMotion)}
                  data-visible={hasGame}
                  inert={!hasGame}
                >
                  {hasGame && selectedCharacter ? (
                    <BreadcrumbLink asChild className="cursor-pointer truncate">
                      <button
                        type="button"
                        title={gameName}
                        onClick={() => setSelectedCharacter(null)}
                      >
                        {gameName}
                      </button>
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage
                      aria-current={hasGame ? 'page' : undefined}
                      className="truncate"
                      title={gameName}
                    >
                      {gameName ?? lastGameName}
                    </BreadcrumbPage>
                  )}
                </BreadcrumbItem>
                <BreadcrumbItem
                  aria-hidden={!hasCharacter || undefined}
                  className={cn(
                    'grid min-w-0 grid-cols-[0fr] gap-0 data-[visible=true]:grid-cols-[1fr]',
                    crumbMotion,
                    'motion-safe:transition-[opacity,translate,grid-template-columns]',
                  )}
                  data-visible={hasCharacter}
                  inert={!hasCharacter}
                >
                  <span className="flex items-center gap-1 overflow-hidden sm:gap-2.5">
                    <CaretRightIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0"
                    />
                    <BreadcrumbPage
                      aria-current={hasCharacter ? 'page' : undefined}
                      className="truncate"
                      title={characterName}
                    >
                      {characterName ?? lastCharacterName}
                    </BreadcrumbPage>
                  </span>
                </BreadcrumbItem>
              </BreadcrumbList>
            </div>
          )}
        </Breadcrumb>
      </div>
    </div>
  );
}
