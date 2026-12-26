import { PlusIcon } from '@phosphor-icons/react';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ColorPickerRow } from '@/components/ui/ColorPickerRow';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useSettings } from '@/context/SettingsContext';
import {
  type UpdateGameInput,
  updateGame,
} from '@/lib/application/gameCommands';
import { DEFAULT_BUTTON_PALETTE } from '@/lib/defaults';
import { reportError } from '@/lib/errors';
import { notify } from '@/lib/notifications';
import type { Game } from '@/lib/types';

interface ButtonColorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  game: Game;
}

export function ButtonColorDialog({
  open,
  onOpenChange,
  game,
}: ButtonColorDialogProps) {
  const { notationColors } = useSettings();
  const usesButtonColors = game.notationProfile !== 'tekken';
  const [baseline, setBaseline] = useState<{
    gameId: string;
    colors: Map<string, string | undefined>;
  }>();
  const [newButtonName, setNewButtonName] = useState('');
  const newButtonId = useId();
  useEffect(() => {
    if (!open) {
      setBaseline(undefined);
    } else if (baseline?.gameId !== game.id) {
      const storedColors = new Map(Object.entries(game.buttonColors ?? {}));
      setBaseline({
        gameId: game.id,
        colors: new Map(
          game.buttonLayout.map((button) => [button, storedColors.get(button)]),
        ),
      });
      setNewButtonName('');
    }
  }, [open, game, baseline]);

  const changeGame = async (
    change: (current: Game) => UpdateGameInput | undefined,
  ) => {
    try {
      await updateGame(game.id, change);
    } catch (error) {
      reportError('ButtonColorDialog.updateGame', error);
      notify.error('Could not save game button changes. Please try again.');
    }
  };

  const resetColor = (button: string) => {
    if (baseline?.gameId !== game.id || !baseline.colors.has(button)) return;
    const originalColor = baseline.colors.get(button);
    void changeGame(({ buttonLayout, buttonColors }) => {
      if (!buttonLayout.includes(button)) return;
      const colors = new Map(Object.entries(buttonColors ?? {}));
      if (colors.get(button) === originalColor) return;
      if (originalColor === undefined) colors.delete(button);
      else colors.set(button, originalColor);
      return { buttonColors: Object.fromEntries(colors) };
    });
  };

  const name = newButtonName.trim();
  const canAdd = Boolean(name) && !game.buttonLayout.includes(name);
  const addButton = () => {
    if (!canAdd) return;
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-w-[605px] flex-col overflow-hidden"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle accented className="wrap-anywhere">
            {usesButtonColors ? 'Button Colors' : 'Game Buttons'} — {game.name}
          </DialogTitle>
        </DialogHeader>
        <DialogBody
          role="region"
          aria-label={usesButtonColors ? 'Game button colors' : 'Game buttons'}
          tabIndex={0}
          className="-mx-1 px-1 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {game.buttonLayout.map((btn) => (
              <ColorPickerRow
                key={btn}
                label={btn}
                onReset={usesButtonColors ? () => resetColor(btn) : undefined}
                resetDisabled={
                  baseline?.gameId !== game.id ||
                  !baseline.colors.has(btn) ||
                  baseline.colors.get(btn) === game.buttonColors?.[btn]
                }
                {...(usesButtonColors
                  ? {
                      value:
                        game.buttonColors?.[btn] || notationColors.direction,
                      onChange: (hex: string) =>
                        void changeGame(({ buttonLayout, buttonColors }) =>
                          buttonLayout.includes(btn) &&
                          buttonColors?.[btn] !== hex
                            ? { buttonColors: { ...buttonColors, [btn]: hex } }
                            : undefined,
                        ),
                    }
                  : {})}
                onRemove={() =>
                  void changeGame(({ buttonLayout, buttonColors }) => {
                    if (!buttonLayout.includes(btn)) return;
                    const colors = { ...buttonColors };
                    delete colors[btn];
                    return {
                      buttonLayout: buttonLayout.filter(
                        (button) => button !== btn,
                      ),
                      buttonColors: colors,
                    };
                  })
                }
              />
            ))}
          </div>
        </DialogBody>
        <form
          className="flex shrink-0 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            addButton();
          }}
        >
          <label htmlFor={newButtonId} className="sr-only">
            Button name
          </label>
          <Input
            id={newButtonId}
            placeholder="Button name (e.g. LP)"
            value={newButtonName}
            onChange={(e) => setNewButtonName(e.target.value)}
            className="min-w-0"
          />
          <Button
            type="submit"
            variant="outline"
            className="shrink-0"
            disabled={!canAdd}
          >
            <PlusIcon className="w-4 h-4 mr-1" weight="bold" />
            Add
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
