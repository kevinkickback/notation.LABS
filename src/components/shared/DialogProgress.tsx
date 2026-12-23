export function DialogProgress({
  label,
  value,
  max = 100,
}: {
  label: string;
  value?: number;
  max?: number;
}) {
  return (
    <progress
      aria-label={label}
      value={value}
      max={max}
      className="block h-2 w-full accent-[var(--accent-text)]"
    />
  );
}
