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
  const renderedSize = image ? Math.round(size * 1.2) : size;
  const svgProps = {
    width: renderedSize,
    height: renderedSize,
    viewBox: '0 0 36 36',
    className,
    style: { color: readableColor(color) },
  };

  if (image) {
    return (
      <svg {...svgProps} role="img" aria-labelledby={titleId}>
        <title id={titleId}>{label ?? `Button ${button}`}</title>
        <image href={image} width="36" height="36" />
      </svg>
    );
  }

  return (
    <svg {...svgProps} role="img" aria-labelledby={titleId}>
      <title id={titleId}>{label ?? `Button ${button}`}</title>
      {iconStyle === 'round' && (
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

      {iconStyle === 'square' && (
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

      {iconStyle === 'hexagon' && (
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
