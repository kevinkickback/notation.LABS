import { useId } from 'react';
import { readableColor } from '@/lib/colorContrast';
import type { IconStyle, NotationProfile } from '@/lib/types';
import { getTekkenButtonIcon } from './tekkenButtonIcons';

interface ButtonIconProps {
  button: string;
  label?: string;
  size?: number;
  color?: string;
  className?: string;
  iconStyle?: IconStyle;
  notationProfile?: NotationProfile;
  accentColor?: string;
}

function resolveShape(
  _button: string,
  iconStyle: IconStyle,
): 'circle' | 'square' | 'hexagon' {
  if (iconStyle === 'round') return 'circle';
  if (iconStyle === 'square') return 'square';
  return 'hexagon';
}

export function ButtonIcon({
  button,
  label,
  size = 36,
  color = 'currentColor',
  className = '',
  iconStyle = 'hexagon',
  notationProfile,
  accentColor,
}: ButtonIconProps) {
  const titleId = useId();
  const image =
    notationProfile === 'tekken'
      ? getTekkenButtonIcon(button, accentColor)
      : undefined;
  if (image) {
    const tekkenSize = Math.round(size * 1.25);
    return (
      <img
        src={image}
        alt={label ?? `Button ${button}`}
        width={tekkenSize}
        height={tekkenSize}
        className={className}
      />
    );
  }

  const svgProps = {
    width: size,
    height: size,
    viewBox: '0 0 36 36',
    className,
    style: { color: readableColor(color) },
  };

  const shape = resolveShape(button, iconStyle);

  return (
    <svg {...svgProps} role="img" aria-labelledby={titleId}>
      <title id={titleId}>{label ?? `Button ${button}`}</title>
      {shape === 'circle' && (
        <>
          <circle
            cx="18"
            cy="18"
            r="16"
            fill="currentColor"
            opacity="0.08"
            stroke="none"
          />
          <circle
            cx="18"
            cy="18"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
        </>
      )}

      {shape === 'square' && (
        <>
          <rect
            x="4"
            y="4"
            width="28"
            height="28"
            rx="4"
            fill="currentColor"
            opacity="0.08"
            stroke="none"
          />
          <rect
            x="4"
            y="4"
            width="28"
            height="28"
            rx="4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
        </>
      )}

      {shape === 'hexagon' && (
        <>
          <path
            d="M 18 2 L 32 10 L 32 26 L 18 34 L 4 26 L 4 10 Z"
            fill="currentColor"
            opacity="0.08"
            stroke="none"
          />
          <path
            d="M 18 2 L 32 10 L 32 26 L 18 34 L 4 26 L 4 10 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
        </>
      )}

      <text
        x="18"
        y="18"
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize="14"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        {button}
      </text>
    </svg>
  );
}
