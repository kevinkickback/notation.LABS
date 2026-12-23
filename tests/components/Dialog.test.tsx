import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

describe('Dialog', () => {
  it('starts at the title, tabs to the first field, and restores focus on close', async () => {
    function ControlledDialog() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open editor
          </button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogTitle>Editor</DialogTitle>
              <DialogDescription>Edit a field</DialogDescription>
              <input aria-label="Field" />
              <button type="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
            </DialogContent>
          </Dialog>
        </>
      );
    }
    const user = userEvent.setup();
    render(<ControlledDialog />);
    const opener = screen.getByRole('button', { name: 'Open editor' });
    await user.click(opener);
    const title = screen.getByRole('heading', { name: 'Editor' });
    expect(document.activeElement).toBe(title);
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole('textbox', { name: 'Field' }),
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(opener);
  });
});
