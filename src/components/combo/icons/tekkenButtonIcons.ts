import button1Svg from '@/assets/button-icons/tekken/1.svg?raw';
import button2Svg from '@/assets/button-icons/tekken/2.svg?raw';
import button3Svg from '@/assets/button-icons/tekken/3.svg?raw';
import button4Svg from '@/assets/button-icons/tekken/4.svg?raw';
import { getAccentAppearance } from '@/lib/accentAppearance';

const BUTTON_SVGS = {
  '1': button1Svg,
  '2': button2Svg,
  '3': button3Svg,
  '4': button4Svg,
};

function svgUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const TEKKEN_BUTTON_ICONS = {
  '1': svgUrl(button1Svg),
  '2': svgUrl(button2Svg),
  '3': svgUrl(button3Svg),
  '4': svgUrl(button4Svg),
};

export function getTekkenButtonIcon(
  button: string,
  accent?: string,
): string | undefined {
  if (button !== '1' && button !== '2' && button !== '3' && button !== '4')
    return undefined;
  if (!accent) return TEKKEN_BUTTON_ICONS[button];

  const { foreground } = getAccentAppearance(accent);

  // Recolor the active dot and add an inner ring so its position is visible
  // even when the accent matches the inactive dots.
  return svgUrl(
    BUTTON_SVGS[button]
      .replace('#cd1d50', accent)
      .replace('#a71333', `color-mix(in srgb, ${accent} 82%, black)`)
      .replace(
        '<circle r="15.72" style="fill:url(#a)"/>',
        `$&<circle r="10" fill="none" stroke="${foreground}" stroke-width="3"/>`,
      ),
  );
}
