import { type CSSProperties, Fragment, type ReactNode, useMemo } from 'react';
import '@/styles/combo-notation.css';
import { getTokenColor } from '@/components/combo/comboDisplayUtils';
import { useSettings } from '@/context/SettingsContext';
import { getAccentAppearance } from '@/lib/accentAppearance';
import { readableColor } from '@/lib/colorContrast';
import { DEFAULT_SETTINGS } from '@/lib/defaults';
import {
  getButtonAccessibilityLabel,
  getMechanicAccessibilityLabel,
  getNotationProfileDefinition,
} from '@/lib/notationProfiles';
import type {
  ComboToken,
  Game,
  NotationColors,
  UserSettings,
} from '@/lib/types';
import {
  DIRECTION_MODIFIERS,
  DIRECTION_NAMES,
  getDelimitedButton,
  getNrsHoldAssociations,
  getRepeatParenIndices,
  groupTokensWithButtons,
  isDescriptiveBracketAnnotation,
  isLiteralParenUnknown,
  isStructuralGroupingParen,
  LETTER_DIR_TO_NUMPAD,
  REPEAT_PAREN_COLOR,
  shouldRenderMechanicBadge,
  TEKKEN_EXPLICIT_MOVE_BOUNDARIES,
} from './comboDisplayUtils';
import { ButtonIcon } from './icons/ButtonIcon';
import { CounterHitIcon } from './icons/CounterHitIcon';
import { MotionIcon } from './icons/MotionIcon';

const STANDARD_ICON_SEPARATORS = new Map<
  string,
  { kind: 'link' | 'chain' | 'landing'; label: string; glyph: string }
>([
  [',', { kind: 'link', label: 'Link', glyph: '→' }],
  ['>', { kind: 'chain', label: 'Chain', glyph: '›' }],
  ['|>', { kind: 'landing', label: 'Landing', glyph: '|›' }],
] as const);

const INLINE_SEPARATOR_PATHS = {
  link: { width: 28, path: 'M3 16h22m-7-7 7 7-7 7' },
  chain: { width: 18, path: 'M5 8l8 8-8 8' },
  landing: { width: 25, path: 'M5 9v14m7-14 8 7-8 7' },
};

const CONNECTED_INLINE_OPERATORS = new Set(['~', '+', 'or', '/', '_', 'xx']);
const TEKKEN_INLINE_OPERATORS = new Set(['<', ':', '#', '.']);
const MOVE_BOUNDARY_CONNECTOR = {
  kind: 'chain',
  label: 'Move boundary',
  glyph: '→',
} as const;

interface ComboDisplayProps {
  tokens: ComboToken[];
  game?: Game;
  mode?: 'colored-text' | 'visual-icons';
  className?: string;
  notationColors?: NotationColors;
  iconSeparatorStyle?: UserSettings['iconSeparatorStyle'];
  scale?: number;
}

export function ComboDisplay({
  tokens,
  game,
  mode = 'colored-text',
  className = '',
  notationColors,
  iconSeparatorStyle,
  scale,
}: ComboDisplayProps) {
  const settings = useSettings();
  const colors = notationColors ?? settings.notationColors;
  const comboScale = scale ?? settings.comboScale ?? 1;
  const iconStyle = settings.iconStyle ?? 'hexagon';
  const motionIconStyle = settings.motionIconStyle ?? 'joystick';
  const notationProfile = game?.notationProfile ?? 'standard';
  const connected =
    (iconSeparatorStyle ?? settings.iconSeparatorStyle) === 'connected';
  const tekkenAccent = useMemo(
    () =>
      notationProfile === 'tekken'
        ? getAccentAppearance(settings.accentColor).background
        : undefined,
    [notationProfile, settings.accentColor],
  );
  const buttonColors = useMemo(() => {
    if (!tekkenAccent) return game?.buttonColors;
    const buttons = [
      ...getNotationProfileDefinition('tekken').defaultButtons,
      ...(game?.buttonLayout ?? []),
    ];
    return Object.fromEntries(
      buttons.map((button) => [button.toUpperCase(), tekkenAccent]),
    );
  }, [game?.buttonColors, game?.buttonLayout, tekkenAccent]);
  // Tekken 8 uses commas within moves when an explicit move boundary is present.
  const tekkenCommasAreInternal =
    notationProfile === 'tekken' &&
    tokens.some(
      (token) =>
        token.type === 'separator' &&
        TEKKEN_EXPLICIT_MOVE_BOUNDARIES.has(token.value),
    );
  const nrsHoldAssociations = useMemo(
    () =>
      notationProfile === 'nrs'
        ? getNrsHoldAssociations(tokens)
        : {
            heldInputIndices: new Set<number>(),
            appliedAnnotationIndices: new Set<number>(),
          },
    [notationProfile, tokens],
  );

  const repeatParenIndices = useMemo(
    () => getRepeatParenIndices(tokens),
    [tokens],
  );
  const groups = useMemo(
    () => groupTokensWithButtons(tokens, colors, buttonColors),
    [tokens, colors, buttonColors],
  );
  const indexedGroups = useMemo(() => {
    let flatIdx = 0;
    return groups.map((g) => ({
      buttonColor: g.buttonColor,
      tokens: g.tokens.map((t) => ({ token: t, flatIndex: flatIdx++ })),
    }));
  }, [groups]);

  const renderColoredToken = (
    token: ComboToken,
    idx: number,
    groupColor?: string,
  ) => {
    const isDescriptiveBracket = isDescriptiveBracketAnnotation(token);
    const isParenUnknown = isLiteralParenUnknown(token);
    const isStructuralParen = isStructuralGroupingParen(token);
    const isTekkenNeutral =
      notationProfile === 'tekken' &&
      token.type === 'direction' &&
      token.value.toLowerCase() === 'n';
    const color = readableColor(
      !isDescriptiveBracket &&
        !isParenUnknown &&
        !isStructuralParen &&
        !isTekkenNeutral &&
        groupColor
        ? groupColor
        : getTokenColor(token, colors, buttonColors),
    );

    if (token.type === 'repeat-start') {
      if (!repeatParenIndices.has(idx)) return null;
      return (
        <span
          key={idx}
          style={{
            color: readableColor(REPEAT_PAREN_COLOR),
            fontSize: `${1.125 * comboScale}rem`,
          }}
          className="font-medium tracking-tight"
        >
          (
        </span>
      );
    }

    if (token.type === 'repeat-end') {
      const showParen = repeatParenIndices.has(idx);
      const repeatDisplayValue = token.repeatLabel ?? token.repeatCount;
      return (
        <span key={idx} className="inline-flex items-baseline">
          {showParen && (
            <span
              style={{
                color: readableColor(REPEAT_PAREN_COLOR),
                fontSize: `${1.125 * comboScale}rem`,
              }}
              className="font-medium tracking-tight"
            >
              )
            </span>
          )}
          <sup
            style={{
              color: readableColor(REPEAT_PAREN_COLOR),
              fontSize: `${0.75 * comboScale}rem`,
            }}
            className="font-medium ml-0.5"
          >
            ×{repeatDisplayValue}
          </sup>
        </span>
      );
    }

    const isCH = token.type === 'modifier' && token.value === 'CH';
    const isParenAnnotation =
      token.type === 'modifier' && token.value.startsWith('(');
    const hasPreservedWhitespace = /\s$/.test(token.rawValue);
    const hasAdjacentSeparatorSpacing =
      token.type === 'separator' &&
      (hasPreservedWhitespace ||
        (idx > 0 && /\s$/.test(tokens[idx - 1].rawValue)));

    return (
      <span
        key={idx}
        style={{ color }}
        className={`${
          token.type === 'separator'
            ? `font-medium tracking-tight whitespace-pre${hasAdjacentSeparatorSpacing ? '' : ' mx-1'}`
            : isCH || isParenAnnotation
              ? 'font-medium tracking-tight whitespace-pre mx-1'
              : isDescriptiveBracket
                ? 'font-medium tracking-tight whitespace-pre mr-1'
                : 'font-medium tracking-tight whitespace-pre'
        }`}
      >
        {token.rawValue}
      </span>
    );
  };

  const getIconSeparator = (value: string) => {
    if (value === '|>') return STANDARD_ICON_SEPARATORS.get(value);
    if (value === 'link' || value === 'linked') {
      return STANDARD_ICON_SEPARATORS.get(',');
    }
    const explicitBoundary = TEKKEN_EXPLICIT_MOVE_BOUNDARIES.has(value);
    if (notationProfile === 'standard') {
      return STANDARD_ICON_SEPARATORS.get(explicitBoundary ? '>' : value);
    }
    if (explicitBoundary || (value === ',' && !tekkenCommasAreInternal)) {
      return MOVE_BOUNDARY_CONNECTOR;
    }
  };

  const renderIconToken = (
    token: ComboToken,
    idx: number,
    groupColor?: string,
  ) => {
    const isDescriptiveBracket = isDescriptiveBracketAnnotation(token);
    const isParenUnknown = isLiteralParenUnknown(token);
    const isStructuralParen = isStructuralGroupingParen(token);
    const isTekkenNeutral =
      notationProfile === 'tekken' &&
      token.type === 'direction' &&
      token.value.toLowerCase() === 'n';
    const color = readableColor(
      !isDescriptiveBracket &&
        !isParenUnknown &&
        !isStructuralParen &&
        !isTekkenNeutral &&
        groupColor
        ? groupColor
        : getTokenColor(token, colors, buttonColors),
    );

    if (token.type === 'repeat-start') {
      if (!repeatParenIndices.has(idx)) return null;
      return (
        <span
          key={idx}
          style={{
            color: readableColor(REPEAT_PAREN_COLOR),
            fontSize: `${1.125 * comboScale}rem`,
          }}
          className="font-medium"
        >
          (
        </span>
      );
    }

    if (token.type === 'repeat-end') {
      const showParen = repeatParenIndices.has(idx);
      const repeatDisplayValue = token.repeatLabel ?? token.repeatCount;
      return (
        <span key={idx} className="inline-flex items-baseline">
          {showParen && (
            <span
              style={{
                color: readableColor(REPEAT_PAREN_COLOR),
                fontSize: `${1.125 * comboScale}rem`,
              }}
              className="font-medium"
            >
              )
            </span>
          )}
          <sup
            style={{
              color: readableColor(REPEAT_PAREN_COLOR),
              fontSize: `${0.75 * comboScale}rem`,
            }}
            className="font-medium ml-0.5"
          >
            ×{repeatDisplayValue}
          </sup>
        </span>
      );
    }

    switch (token.type) {
      case 'motion':
        return (
          <MotionIcon
            key={idx}
            motion={token.value}
            size={Math.round(40 * comboScale)}
            color={color}
            iconStyle={motionIconStyle}
          />
        );
      case 'direction': {
        // Normalise letter directions to numpad for joystick mode; preserve case for arrows
        // mode so hold (D/F) and tap (d/f) resolve to different icons.
        const numpad =
          LETTER_DIR_TO_NUMPAD[token.value.toLowerCase()] ?? token.value;
        if (numpad === '5' && !isTekkenNeutral) return null;
        const isTekkenHold =
          notationProfile === 'tekken' &&
          token.value !== token.value.toLowerCase();
        const isNrsHold = nrsHoldAssociations.heldInputIndices.has(idx);
        const isHeldDirection = isTekkenHold || isNrsHold;
        const directionName =
          DIRECTION_NAMES[token.value.toLowerCase()] ?? token.value;
        const directionLabel = isTekkenNeutral
          ? 'Neutral'
          : notationProfile === 'tekken'
            ? `${isHeldDirection ? 'Hold' : 'Tap'} ${directionName}`
            : isHeldDirection
              ? `Hold ${directionName}`
              : directionName;
        const motionArg = isTekkenNeutral
          ? 'N'
          : motionIconStyle === 'arrows'
            ? token.value
            : numpad;
        return (
          <MotionIcon
            key={idx}
            motion={motionArg}
            size={Math.round(40 * comboScale)}
            color={color}
            iconStyle={motionIconStyle}
            hold={isHeldDirection}
            label={directionLabel}
          />
        );
      }
      case 'button': {
        const isHeldButton = nrsHoldAssociations.heldInputIndices.has(idx);
        const buttonLabel = getButtonAccessibilityLabel(
          notationProfile,
          token.value,
        );
        const buttonIcon = (
          <ButtonIcon
            button={token.value}
            notationProfile={notationProfile}
            accentColor={tekkenAccent}
            size={Math.round(30 * comboScale)}
            color={color}
            iconStyle={iconStyle}
            label={isHeldButton ? `Hold ${buttonLabel}` : buttonLabel}
          />
        );
        return isHeldButton ? (
          <HeldInputIndicator key={idx}>{buttonIcon}</HeldInputIndicator>
        ) : (
          <span key={idx} className="inline-flex">
            {buttonIcon}
          </span>
        );
      }
      case 'modifier': {
        if (nrsHoldAssociations.appliedAnnotationIndices.has(idx)) {
          return null;
        }
        if (token.value === 'CH') {
          return (
            <CounterHitIcon
              key={idx}
              size={Math.round(30 * comboScale)}
              color={color}
            />
          );
        }
        const dirNum = DIRECTION_MODIFIERS[token.value.toLowerCase()];
        if (dirNum) {
          if (dirNum === '5') return null;
          return (
            <MotionIcon
              key={idx}
              motion={dirNum}
              size={Math.round(40 * comboScale)}
              color={color}
              iconStyle={motionIconStyle}
            />
          );
        }
        // Delimited inputs (e.g. [2] for held down or [A] for a held button).
        const delimitedButton = getDelimitedButton(token.value);
        if (delimitedButton && !isDescriptiveBracketAnnotation(token)) {
          const isSpecialKeyword = /^(charge|hold|release|whiff)$/i.test(
            delimitedButton.button,
          );
          if (!isSpecialKeyword) {
            const normalizedButton = delimitedButton.button.toUpperCase();
            const isHeldNumpadDirection =
              notationProfile === 'standard' &&
              delimitedButton.kind === 'hold' &&
              /^[1-46-9]$/.test(normalizedButton) &&
              !game?.buttonLayout.some(
                (button) => button.toUpperCase() === normalizedButton,
              );
            if (isHeldNumpadDirection) {
              return (
                <MotionIcon
                  key={idx}
                  motion={normalizedButton}
                  size={Math.round(40 * comboScale)}
                  color={color}
                  iconStyle={motionIconStyle}
                  hold
                  label={`Hold ${DIRECTION_NAMES[normalizedButton]}`}
                />
              );
            }
            const actionLabel =
              delimitedButton.kind === 'hold' ? 'Hold' : 'Release';
            return (
              <span key={idx} className="inline-flex items-center gap-0.5">
                <span
                  aria-hidden="true"
                  style={{ color, fontSize: `${1.1 * comboScale}rem` }}
                  className="font-medium"
                >
                  {delimitedButton.leadingDelimiter}
                </span>
                <ButtonIcon
                  button={normalizedButton}
                  notationProfile={notationProfile}
                  accentColor={tekkenAccent}
                  size={Math.round(30 * comboScale)}
                  color={color}
                  iconStyle={iconStyle}
                  label={`${actionLabel} ${getButtonAccessibilityLabel(
                    notationProfile,
                    normalizedButton,
                  )}`}
                />
                <span
                  aria-hidden="true"
                  style={{ color, fontSize: `${1.1 * comboScale}rem` }}
                  className="font-medium"
                >
                  {delimitedButton.trailingDelimiter}
                </span>
              </span>
            );
          }
        }
        if (shouldRenderMechanicBadge(notationProfile, token.value)) {
          return (
            <MechanicBadge
              key={idx}
              value={token.value.trim()}
              color={color}
              label={getMechanicAccessibilityLabel(
                notationProfile,
                token.value,
              )}
            />
          );
        }
        if (
          notationProfile === 'tekken' &&
          (token.value === '(' || token.value === ')')
        ) {
          return (
            <span
              key={idx}
              role="img"
              aria-label={
                token.value === '('
                  ? 'Start required omitted input'
                  : 'End required omitted input'
              }
              className="font-medium"
              style={{ color, fontSize: `${1.1 * comboScale}rem` }}
            >
              {token.value}
            </span>
          );
        }
        return (
          <span
            key={idx}
            className={`font-medium tracking-tight${token.value.startsWith('(') ? ' mx-1' : isDescriptiveBracketAnnotation(token) ? ' mr-1' : ''}`}
            style={{ color, fontSize: `${1.25 * comboScale}rem` }}
          >
            {token.value}
          </span>
        );
      }
      case 'separator': {
        if (tekkenCommasAreInternal && token.value === ',') return null;
        const separator = getIconSeparator(token.value);
        if (!connected && separator) {
          const kind =
            separator === MOVE_BOUNDARY_CONNECTOR ? 'link' : separator.kind;
          const { width, path } = INLINE_SEPARATOR_PATHS[kind];
          const scale = comboScale * (notationProfile === 'tekken' ? 1.125 : 1);
          return (
            <svg
              key={idx}
              role="img"
              aria-label={separator.label}
              className="mx-1 shrink-0"
              width={width * scale}
              height={32 * scale}
              viewBox={`0 0 ${width} 32`}
              fill="none"
              stroke={color}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={path} />
            </svg>
          );
        }
        return (
          <span
            key={idx}
            className="font-bold mx-1 leading-none"
            style={{ color, fontSize: `${1.5 * comboScale}rem` }}
          >
            {separator ? (
              <span role="img" aria-label={separator.label}>
                {separator.glyph}
              </span>
            ) : (
              token.value
            )}
          </span>
        );
      }
      default:
        return (
          <span
            key={idx}
            className="font-mono"
            style={{ color, fontSize: `${1 * comboScale}rem` }}
          >
            {token.value}
          </span>
        );
    }
  };

  if (mode === 'colored-text') {
    return (
      <div
        className={`combo-display flex flex-wrap items-center font-mono ${className}`}
        style={{ fontSize: `${1.125 * comboScale}rem` }}
      >
        {indexedGroups.map((group, groupIdx) => {
          const groupKey = `${groupIdx}-${group.tokens.map(({ token }) => token.value).join('')}`;
          return (
            <div key={groupKey} className="flex items-center">
              {group.tokens.map(({ token, flatIndex }) =>
                renderColoredToken(token, flatIndex, group.buttonColor),
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Treat a run of visual boundaries that contains a landing as one marker.
  // Text mode above shows the original notation.
  const iconGroups: typeof indexedGroups = [];
  const boundaries: typeof indexedGroups = [];
  const flushBoundaries = () => {
    const landing = boundaries.find(
      ({ tokens: [{ token }] }) => token.value === '|>',
    );
    iconGroups.push(...(landing ? [landing] : boundaries));
    boundaries.length = 0;
  };
  for (const group of indexedGroups) {
    const { token } = group.tokens[0];
    if (token.type === 'separator' && getIconSeparator(token.value)) {
      boundaries.push(group);
    } else {
      flushBoundaries();
      iconGroups.push(group);
    }
  }
  flushBoundaries();

  if (connected) {
    const sections: Array<{
      key: number;
      content: ReactNode[];
      separator?: { token: ComboToken; flatIndex: number };
    }> = [];
    let content: ReactNode[] = [];
    for (const group of iconGroups) {
      const first = group.tokens[0];
      if (
        first.token.type === 'separator' &&
        !CONNECTED_INLINE_OPERATORS.has(first.token.value.toLowerCase()) &&
        !(
          notationProfile === 'tekken' &&
          TEKKEN_INLINE_OPERATORS.has(first.token.value)
        ) &&
        !(tekkenCommasAreInternal && first.token.value === ',')
      ) {
        sections.push({ key: first.flatIndex, content, separator: first });
        content = [];
      } else {
        for (const { token, flatIndex } of group.tokens) {
          const icon = renderIconToken(token, flatIndex, group.buttonColor);
          if (icon !== null) content.push(icon);
        }
      }
    }
    if (content.length) sections.push({ key: tokens.length, content });

    return (
      <div
        className={`combo-display combo-connected flex flex-wrap items-center ${className}`}
        style={
          {
            fontSize: `${comboScale}rem`,
            '--combo-separator-color': readableColor(
              colors.separator || DEFAULT_SETTINGS.notationColors.separator,
            ),
          } as CSSProperties
        }
      >
        {sections.map(({ key, content, separator }, index) => {
          const connector =
            separator && getIconSeparator(separator.token.value);
          const previous = sections[index - 1];
          const previousConnector =
            previous?.separator &&
            getIconSeparator(previous.separator.token.value);
          const leading =
            previousConnector?.kind === 'landing'
              ? 'landing'
              : previousConnector
                ? 'notch'
                : 'flat';
          return (
            <Fragment key={key}>
              {content.length > 0 && (
                <span className="combo-connected-section">
                  <span
                    className="combo-connected-tile"
                    data-leading={leading}
                    data-trailing={separator ? connector?.kind : 'finish'}
                  >
                    {content}
                    {connector?.kind === 'landing' && (
                      <span
                        className="combo-connected-landing-edge"
                        data-connector="landing"
                        role="img"
                        aria-label={connector.label}
                      />
                    )}
                  </span>
                  {connector && connector.kind !== 'landing' && (
                    <span
                      className="combo-connected-connector"
                      data-connector={connector.kind}
                      role="img"
                      aria-label={connector.label}
                    />
                  )}
                </span>
              )}
              {separator &&
                (!connector || !content.length) &&
                renderIconToken(separator.token, separator.flatIndex)}
            </Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`combo-display flex flex-wrap items-center gap-2 ${className}`}
    >
      {iconGroups.map((group, groupIdx) => {
        const groupKey = `${groupIdx}-${group.tokens.map(({ token }) => token.value).join('')}`;
        return (
          <div key={groupKey} className="flex items-center gap-1">
            {group.tokens.map(({ token, flatIndex }) =>
              renderIconToken(token, flatIndex, group.buttonColor),
            )}
          </div>
        );
      })}
    </div>
  );
}

function HeldInputIndicator({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-flex">
      {children}
      <span
        aria-hidden="true"
        className="absolute -right-2 -bottom-1 rounded bg-background px-1 text-[8px] font-bold leading-none text-foreground ring-1 ring-border"
      >
        Hold
      </span>
    </span>
  );
}

function MechanicBadge({
  value,
  color,
  label = `${value} mechanic`,
}: {
  value: string;
  color: string;
  label?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      className="rounded border border-current/40 bg-current/10 px-1.5 py-0.5 font-mono text-xs font-semibold"
      style={{ color }}
    >
      {value}
    </span>
  );
}
