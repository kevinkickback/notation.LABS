import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { ImportDialog, ImportProgressModal } from '@/components/header/ImportDialog';

it('offers a single Cancel action and forwards the selected import options', async () => {
  const user = userEvent.setup();
  const chooseFile = vi.fn();
  const onOpenChange = vi.fn();
  render(<ImportDialog open onOpenChange={onOpenChange} onChooseFile={chooseFile} />);
  const heading = screen.getByRole('heading', { name: 'Import Data' });
  expect(heading.querySelector('[aria-hidden="true"]')?.textContent).toBe('//');
  expect(document.activeElement).toBe(heading);
  const choose = screen.getByRole('button', { name: 'Choose backup file' });
  const cancel = screen.getByRole('button', { name: /^Cancel$/ });
  expect(screen.queryByRole('button', { name: /^Close$/ })).toBeNull();
  expect(cancel.closest('[data-slot="dialog-footer"]')).toBe(choose.closest('[data-slot="dialog-footer"]'));
  await user.click(choose);
  expect(chooseFile).toHaveBeenCalledWith(true, false);
  await user.click(cancel);
  await user.keyboard('{Escape}');
  expect(onOpenChange.mock.calls).toEqual([[false], [false]]);
});

describe('import progress', () => {
  it.each([0, null])('shows validation instead of an empty video counter for total %s', (total) => {
    render(<ImportProgressModal phase="videos" current={0} total={total} onCancel={vi.fn()} />);
    expect(screen.getByText('Checking library records…')).toBeTruthy();
    expect(screen.queryByText(/Importing video/)).toBeNull();
  });

  it('uses Escape to cancel until the final save begins', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const { rerender } = render(<ImportProgressModal phase="videos" current={1} total={2} onCancel={onCancel} />);
    expect(screen.getByText('Importing video 1 of 2…')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
    rerender(<ImportProgressModal phase="committing" current={2} total={2} onCancel={onCancel} />);
    expect(screen.getByText('Saving the restored library. Please wait…')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Cancel import' }) as HTMLButtonElement).disabled).toBe(true);
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
