import { ArrowClockwiseIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSettings, useSettingsActions } from '@/context/SettingsContext';
import { useRecoverableLiveQuery } from '@/hooks/useRecoverableLiveQuery';
import {
  getGames,
  type UpdateGameInput,
  updateGame,
} from '@/lib/application/gameCommands';
import { DEFAULT_BUTTON_PALETTE, DEFAULT_SETTINGS } from '@/lib/defaults';
import { reportError } from '@/lib/errors';
import { notify } from '@/lib/notifications';
import type { Game } from '@/lib/types';

function ColorField({
  label,
  color,
  onChange,
}: {
  label: string;
  color: string;
  onChange: (color: string) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <div className="flex items-center gap-3">
      <label className="relative h-10 w-20 cursor-pointer overflow-hidden rounded-md border border-border shadow-sm focus-within:ring-2 focus-within:ring-ring">
        <span className="absolute inset-0" style={{ backgroundColor: color }} />
        <input
          type="color"
          aria-label={label}
          value={color}
          onChange={(event) => {
            setDraft(undefined);
            onChange(event.target.value);
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      <Input
        type="text"
        aria-label={`${label} hex`}
        value={draft ?? color}
        onChange={(event) => {
          const value = event.target.value;
          setDraft(value);
          const hex = value.trim().replace(/^#/, '');
          if (/^[0-9a-f]{6}$/i.test(hex)) onChange(`#${hex.toLowerCase()}`);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        onBlur={() => setDraft(undefined)}
        className="h-8 w-20 font-mono text-xs"
      />
    </div>
  );
}

export function ColorCustomization() {
  const { notationColors } = useSettings();
  const { setSetting } = useSettingsActions();
  const [selectedGameId, setSelectedGameId] = useState('');
  const [newButtonName, setNewButtonName] = useState('');
  const [attempt, setAttempt] = useState(0);
  const { data: games, error } = useRecoverableLiveQuery(
    async () =>
      (await getGames()).slice().sort((a, b) => a.name.localeCompare(b.name)),
    [],
    attempt,
  );
  const game = games?.find(({ id }) => id === selectedGameId) ?? games?.[0];
  const usesButtonColors = game?.notationProfile !== 'tekken';

  const changeGame = async (
    change: (current: Game) => UpdateGameInput | undefined,
  ) => {
    if (!game) return;
    try {
      await updateGame(game.id, change);
    } catch (error) {
      reportError('ColorCustomization.updateGame', error);
      notify.error('Could not save game button changes. Please try again.');
    }
  };

  const addButton = () => {
    const name = newButtonName.trim();
    if (!game || !name || game.buttonLayout.includes(name)) return;
    setNewButtonName('');
    void changeGame(({ buttonLayout, buttonColors, notationProfile }) =>
      buttonLayout.includes(name)
        ? undefined
        : {
            buttonLayout: [...buttonLayout, name],
            ...(notationProfile !== 'tekken' && {
              buttonColors: {
                ...buttonColors,
                [name]:
                  DEFAULT_BUTTON_PALETTE[
                    buttonLayout.length % DEFAULT_BUTTON_PALETTE.length
                  ],
              },
            }),
          },
    );
  };

  const resetColors = async () => {
    if (!(await setSetting('notationColors', DEFAULT_SETTINGS.notationColors)))
      return;
    await changeGame(({ buttonLayout, notationProfile }) =>
      notationProfile === 'tekken'
        ? undefined
        : {
            buttonColors: Object.fromEntries(
              buttonLayout.map((button, index) => [
                button,
                DEFAULT_BUTTON_PALETTE[index % DEFAULT_BUTTON_PALETTE.length],
              ]),
            ),
          },
    );
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Changes save automatically. Displayed colors adjust to stay readable in
        each theme.
      </p>
      <Card>
        <CardContent>
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <h4 className="text-sm font-medium">Separators</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Color for &gt;, ~, and other combo separators.
              </p>
            </div>
            <ColorField
              label="Separator color"
              color={notationColors.separator}
              onChange={(separator) => {
                if (separator !== notationColors.separator) {
                  void setSetting('notationColors', {
                    ...notationColors,
                    separator,
                  });
                }
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-6">
          <div>
            <h4 className="mb-2 text-sm font-medium">Select Game</h4>
            <Select
              value={game?.id ?? ''}
              onValueChange={(id) => {
                setSelectedGameId(id);
                setNewButtonName('');
              }}
            >
              <SelectTrigger aria-label="Select Game" disabled={!games?.length}>
                <SelectValue
                  placeholder={games ? 'No games' : 'Choose a game'}
                />
              </SelectTrigger>
              <SelectContent>
                {games?.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {error && (
              <div className="mt-2 flex items-center gap-2">
                <p className="text-sm text-muted-foreground">
                  Could not load games.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAttempt(attempt + 1)}
                >
                  Retry
                </Button>
              </div>
            )}
          </div>
          {game && (
            <div key={game.id} className="grid gap-4 pt-2">
              <p className="text-sm text-muted-foreground">
                {usesButtonColors
                  ? 'Button colors also apply to paired motions and modifiers.'
                  : 'Tekken buttons use your app accent color.'}
              </p>
              {game.buttonLayout.map((button) => (
                <div key={button} className="flex items-center gap-2 sm:gap-4">
                  <span className="min-w-0 flex-1 break-words text-sm font-medium">
                    {button} Button
                  </span>
                  {usesButtonColors && (
                    <ColorField
                      label={`${button} button color`}
                      color={game.buttonColors?.[button] || '#3b82f6'}
                      onChange={(color) => {
                        void changeGame(({ buttonLayout, buttonColors }) =>
                          buttonLayout.includes(button) &&
                          buttonColors?.[button] !== color
                            ? {
                                buttonColors: {
                                  ...buttonColors,
                                  [button]: color,
                                },
                              }
                            : undefined,
                        );
                      }}
                    />
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label={`Remove ${button} button`}
                    onClick={() =>
                      void changeGame(({ buttonLayout, buttonColors }) => {
                        if (!buttonLayout.includes(button)) return;
                        const colors = { ...buttonColors };
                        delete colors[button];
                        return {
                          buttonLayout: buttonLayout.filter(
                            (name) => name !== button,
                          ),
                          buttonColors: colors,
                        };
                      })
                    }
                  >
                    <TrashIcon className="size-4" />
                  </Button>
                </div>
              ))}
              <form
                className="flex gap-2 border-t border-border pt-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  addButton();
                }}
              >
                <Input
                  aria-label="Button name"
                  placeholder="Button name (e.g. LP)"
                  value={newButtonName}
                  onChange={(event) => setNewButtonName(event.target.value)}
                  className="h-8 min-w-0"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  disabled={
                    !newButtonName.trim() ||
                    game.buttonLayout.includes(newButtonName.trim())
                  }
                >
                  <PlusIcon className="size-4" />
                  Add
                </Button>
              </form>
            </div>
          )}
        </CardContent>
      </Card>

      <Button onClick={resetColors} variant="outline">
        <ArrowClockwiseIcon className="size-4" />
        Reset to Defaults
      </Button>
    </div>
  );
}
