import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { LibraryCommandPalette } from '@/components/shared/LibraryCommandPalette';

it('restores the command search when returning from a picker and runs only the selected target', async () => {
  const selectFirst = vi.fn();
  const selectSecond = vi.fn();
  function Fixture() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>Open palette</button>
        <LibraryCommandPalette
          title="Game Library commands"
          open={open}
          onOpenChange={setOpen}
          commands={[{
            id: 'buttons', label: 'Edit game buttons',
            pick: { searchLabel: 'Search games', choices: [
              { id: 'first', label: 'First game', run: selectFirst },
              { id: 'second', label: 'Second game', run: selectSecond },
            ] },
          }]}
        />
      </>
    );
  }
  const user = userEvent.setup();
  render(<Fixture />);
  const opener = screen.getByRole('button', { name: 'Open palette' });
  await user.click(opener);
  await user.type(screen.getByRole('combobox', { name: 'Search commands' }), 'buttons{Enter}');
  await user.type(screen.getByRole('combobox', { name: 'Search games' }), 'first{Escape}');
  const search = screen.getByRole('combobox', { name: 'Search commands' }) as HTMLInputElement;
  expect(search.value).toBe('buttons');
  expect(selectFirst).not.toHaveBeenCalled();

  await user.keyboard('{Enter}');
  await user.type(screen.getByRole('combobox', { name: 'Search games' }), 'second{Enter}');
  await waitFor(() => expect(selectSecond).toHaveBeenCalledTimes(1));
  expect(selectFirst).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(opener);
});
