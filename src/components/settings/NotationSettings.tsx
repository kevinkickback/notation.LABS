import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { ComboDisplay } from '@/components/combo/ComboDisplay';
import { ButtonIcon } from '@/components/combo/icons/ButtonIcon';
import { MotionIcon } from '@/components/combo/icons/MotionIcon';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Slider } from '@/components/ui/slider';
import { useSettings, useSettingsActions } from '@/context/SettingsContext';
import { notify } from '@/lib/notifications';
import { parseComboNotation } from '@/lib/parser';
import type {
  DisplayMode,
  IconStyle,
  MotionIconStyle,
  UserSettings,
} from '@/lib/types';

const SAMPLE_COMBO = '5L , 2M > 236H |> j.L';
const separatorSample = parseComboNotation('L , M > H');

const SCALE_LABELS: Record<number, string> = {
  0.75: 'Small',
  1: 'Default',
  1.25: 'Large',
  1.5: 'Extra Large',
};

export function NotationSettings() {
  const settings = useSettings();
  const { setSetting } = useSettingsActions();
  const displayModeBaseId = useId();
  const iconStyleBaseId = useId();
  const coloredTextId = `${displayModeBaseId}-colored-text`;
  const visualIconsId = `${displayModeBaseId}-visual-icons`;
  const roundStyleId = `${iconStyleBaseId}-round`;
  const squareStyleId = `${iconStyleBaseId}-square`;
  const hexagonStyleId = `${iconStyleBaseId}-hexagon`;

  const updateSetting = async <K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K],
  ) => {
    await setSetting(key, value);
  };
  const sampleTokens = parseComboNotation(SAMPLE_COMBO);
  const scale = settings.comboScale ?? 1;
  const scaleLabel = SCALE_LABELS[scale] || `${Math.round(scale * 100)}%`;

  return (
    <div className="space-y-6 min-w-0">
      {/* Display Mode */}
      <Card>
        <CardContent className="space-y-3">
          <Label>Display Mode</Label>
          <p className="text-sm text-muted-foreground">
            Choose how combo notation appears.
          </p>
          <RadioGroup
            aria-label="Display Mode"
            value={settings.displayMode}
            onValueChange={(v) =>
              updateSetting('displayMode', v as DisplayMode)
            }
            className="flex gap-4"
          >
            <label
              htmlFor={coloredTextId}
              className="flex-1 flex items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
            >
              <RadioGroupItem value="colored-text" id={coloredTextId} />
              <div>
                <div className="font-medium">Colored Text</div>
                <p className="text-sm text-muted-foreground">
                  Color-coded notation text
                </p>
              </div>
            </label>
            <label
              htmlFor={visualIconsId}
              className="flex-1 flex items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
            >
              <RadioGroupItem value="visual-icons" id={visualIconsId} />
              <div>
                <div className="font-medium">Visual Icons</div>
                <p className="text-sm text-muted-foreground">
                  SVG icons for inputs
                </p>
              </div>
            </label>
          </RadioGroup>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3">
          <Label>Icon Separators</Label>
          <p className="text-sm text-muted-foreground">
            Choose inline symbols or connected tiles for Visual Icons. Connected
            tiles follow the move boundaries of each game’s notation profile.
          </p>
          <RadioGroup
            aria-label="Icon Separators"
            value={settings.iconSeparatorStyle ?? 'inline'}
            onValueChange={(value) =>
              updateSetting(
                'iconSeparatorStyle',
                value === 'connected' ? 'connected' : 'inline',
              )
            }
            className="flex flex-wrap gap-4"
          >
            {(['inline', 'connected'] as const).map((style) => (
              <label
                key={style}
                htmlFor={`${iconStyleBaseId}-${style}`}
                className="flex flex-1 basis-52 min-w-0 flex-col items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
              >
                <RadioGroupItem
                  value={style}
                  id={`${iconStyleBaseId}-${style}`}
                />
                <div
                  aria-hidden="true"
                  className="flex flex-1 max-w-full items-center"
                >
                  <ComboDisplay
                    tokens={separatorSample}
                    mode="visual-icons"
                    iconSeparatorStyle={style}
                    scale={0.85}
                    className="justify-center"
                  />
                </div>
                <span className="text-sm font-medium">
                  {style === 'inline' ? 'Inline' : 'Connected'}
                </span>
              </label>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Button Style */}
      <Card>
        <CardContent className="space-y-3">
          <Label>Button Style</Label>
          <p className="text-sm text-muted-foreground">
            Shape of attack button icons and the combo editor’s available
            buttons. Tekken’s attack icons highlight the active button in your
            accent color.
          </p>
          <RadioGroup
            aria-label="Button Style"
            value={settings.iconStyle ?? 'hexagon'}
            onValueChange={(v) => updateSetting('iconStyle', v as IconStyle)}
            className="flex gap-4"
          >
            <label
              htmlFor={roundStyleId}
              className="flex-1 min-w-0 flex flex-col items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
            >
              <RadioGroupItem value="round" id={roundStyleId} />
              <div className="flex gap-1.5">
                <ButtonIcon
                  button="L"
                  size={28}
                  color="oklch(0.75 0.15 150)"
                  iconStyle="round"
                />
                <ButtonIcon
                  button="M"
                  size={28}
                  color="oklch(0.75 0.15 60)"
                  iconStyle="round"
                />
                <ButtonIcon
                  button="H"
                  size={28}
                  color="oklch(0.65 0.2 25)"
                  iconStyle="round"
                />
              </div>
              <span className="text-sm font-medium">Round</span>
            </label>
            <label
              htmlFor={squareStyleId}
              className="flex-1 min-w-0 flex flex-col items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
            >
              <RadioGroupItem value="square" id={squareStyleId} />
              <div className="flex gap-1.5">
                <ButtonIcon
                  button="L"
                  size={28}
                  color="oklch(0.75 0.15 150)"
                  iconStyle="square"
                />
                <ButtonIcon
                  button="M"
                  size={28}
                  color="oklch(0.75 0.15 60)"
                  iconStyle="square"
                />
                <ButtonIcon
                  button="H"
                  size={28}
                  color="oklch(0.65 0.2 25)"
                  iconStyle="square"
                />
              </div>
              <span className="text-sm font-medium">Square</span>
            </label>
            <label
              htmlFor={hexagonStyleId}
              className="flex-1 min-w-0 flex flex-col items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
            >
              <RadioGroupItem value="hexagon" id={hexagonStyleId} />
              <div className="flex gap-1.5">
                <ButtonIcon
                  button="L"
                  size={28}
                  color="oklch(0.75 0.15 150)"
                  iconStyle="hexagon"
                />
                <ButtonIcon
                  button="M"
                  size={28}
                  color="oklch(0.75 0.15 60)"
                  iconStyle="hexagon"
                />
                <ButtonIcon
                  button="H"
                  size={28}
                  color="oklch(0.65 0.2 25)"
                  iconStyle="hexagon"
                />
              </div>
              <span className="text-sm font-medium">Hexagon</span>
            </label>
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Motion Style */}
      <Card>
        <CardContent className="space-y-3">
          <Label>Motion Style</Label>
          <p className="text-sm text-muted-foreground">
            Style of direction and motion icons.
          </p>
          <RadioGroup
            aria-label="Motion Style"
            value={settings.motionIconStyle ?? 'joystick'}
            onValueChange={(v) =>
              updateSetting('motionIconStyle', v as MotionIconStyle)
            }
            className="flex gap-4"
          >
            <label
              htmlFor={`${iconStyleBaseId}-joystick`}
              className="flex-1 min-w-0 flex flex-col items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
            >
              <RadioGroupItem
                value="joystick"
                id={`${iconStyleBaseId}-joystick`}
              />
              <div className="flex gap-1.5 items-center">
                <MotionIcon motion="6" size={28} iconStyle="joystick" />
                <MotionIcon motion="3" size={28} iconStyle="joystick" />
                <MotionIcon motion="2" size={28} iconStyle="joystick" />
              </div>
              <span className="text-sm font-medium">Joystick</span>
            </label>
            <label
              htmlFor={`${iconStyleBaseId}-arrows`}
              className="flex-1 min-w-0 flex flex-col items-center gap-3 p-4 border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer has-[button[data-state=checked]]:border-accent-text"
            >
              <RadioGroupItem value="arrows" id={`${iconStyleBaseId}-arrows`} />
              <div className="flex gap-1.5 items-center">
                <MotionIcon motion="6" size={28} iconStyle="arrows" />
                <MotionIcon motion="3" size={28} iconStyle="arrows" />
                <MotionIcon motion="2" size={28} iconStyle="arrows" />
              </div>
              <span className="text-sm font-medium">Arrows</span>
            </label>
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Combo Scale */}
      <Card>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Combo display size</Label>
              <div className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground">
                  {scaleLabel}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    updateSetting('comboScale', 1);
                    notify.success('Combo size reset to default');
                  }}
                  className="gap-1.5"
                >
                  <ArrowClockwiseIcon className="w-4 h-4" />
                  Reset
                </Button>
              </div>
            </div>
            <Slider
              aria-label="Combo display scale"
              value={[scale]}
              onValueChange={(value) => updateSetting('comboScale', value[0])}
              min={0.75}
              max={1.5}
              step={0.25}
              className="w-full"
            />
            <p className="text-sm text-muted-foreground">
              Resize combo text and icons.
            </p>
            <div className="flex justify-between text-xs text-muted-foreground px-1">
              <span>Small</span>
              <span>Default</span>
              <span>Large</span>
              <span>XL</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Preview</Label>
            <div
              className="notation-preview border border-border rounded-md p-3"
              style={{ fontSize: `${scale}rem` }}
            >
              <ComboDisplay tokens={sampleTokens} mode="colored-text" />
            </div>
            <div
              className="notation-preview border border-border rounded-md p-3 mt-2"
              style={{ fontSize: `${scale}rem` }}
            >
              <ComboDisplay tokens={sampleTokens} mode="visual-icons" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
