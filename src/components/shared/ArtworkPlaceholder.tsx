import { cn } from '@/lib/utils';

export function ArtworkPlaceholder({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const mark =
    words.length > 1
      ? words
          .slice(0, 3)
          .map((word) => Array.from(word)[0])
          .join('')
      : Array.from(words[0] ?? name.trim())
          .slice(0, 3)
          .join('');
  const tone = Array.from(name).reduce(
    (value, character) => (value + (character.codePointAt(0) ?? 0)) % 3,
    0,
  );

  return (
    <div
      className={cn('artwork-placeholder', className)}
      data-artwork-tone={tone}
      aria-hidden="true"
    >
      <span>{mark.toUpperCase()}</span>
    </div>
  );
}
