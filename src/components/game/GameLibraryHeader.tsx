interface GameLibraryHeaderProps {
  gameCount: number;
  visibleCount: number;
}

export function GameLibraryHeader({
  gameCount,
  visibleCount,
}: GameLibraryHeaderProps) {
  const count =
    visibleCount === gameCount ? gameCount : `${visibleCount} of ${gameCount}`;
  return (
    <div className="mb-6 flex flex-col items-start gap-2 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <h2 className="text-[clamp(2.25rem,7.4vw,7rem)] font-black uppercase leading-[0.95] tracking-[-0.06em]">
        Game Library
      </h2>
      <p className="shrink-0 text-sm font-medium text-muted-foreground tabular-nums">
        {count} {gameCount === 1 ? 'game' : 'games'}
      </p>
    </div>
  );
}
