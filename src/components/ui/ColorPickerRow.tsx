import { ArrowClockwiseIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';

interface ColorPickerRowProps {
  label: string;
  value?: string;
  onChange?: (hex: string) => void;
  onRemove?: () => void;
  onReset?: () => void;
  resetDisabled?: boolean;
}

export function ColorPickerRow({
  label,
  value,
  onChange,
  onRemove,
  onReset,
  resetDisabled,
}: ColorPickerRowProps) {
  const [editHex, setEditHex] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm w-8 shrink-0 truncate" title={label}>
        {label}
      </span>
      {onChange && value !== undefined && (
        <>
          <label className="relative w-10 h-7 rounded border border-border cursor-pointer overflow-hidden shrink-0 focus-within:ring-2 focus-within:ring-ring">
            <div
              className="absolute inset-0"
              style={{ backgroundColor: value }}
            />
            <input
              type="color"
              aria-label={`Choose color for ${label}`}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
          </label>
          <input
            type="text"
            aria-label={`Hex color for ${label}`}
            value={editHex ?? value}
            onChange={(e) => {
              const draft = e.target.value;
              setEditHex(draft);
              const trimmed = draft.trim();
              const hex = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
              if (/^#[0-9a-fA-F]{6}$/.test(hex)) onChange(hex);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            onBlur={() => setEditHex(null)}
            className="text-xs font-mono w-[4.5rem] bg-transparent border-b border-dashed border-muted-foreground/40 focus:outline-none focus:border-accent-text"
          />
        </>
      )}
      {onReset && (
        <button
          type="button"
          className="shrink-0 text-muted-foreground transition-colors enabled:hover:text-accent-text focus-visible:text-accent-text focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
          aria-label={`Reset color for ${label}`}
          title={`Restore the color for ${label} from when this dialog opened`}
          onClick={onReset}
          disabled={resetDisabled}
        >
          <ArrowClockwiseIcon
            aria-hidden="true"
            className="size-3.5"
            weight="bold"
          />
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="shrink-0 text-muted-foreground hover:text-destructive transition-colors"
          title={`Remove ${label}`}
        >
          <TrashIcon className="w-3.5 h-3.5" weight="bold" />
        </button>
      )}
    </div>
  );
}
