import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Header } from '@/components/header/Header';
import { indexedDbStorage } from '@/lib/storage/indexedDbStorage';
import { toast } from 'sonner';

vi.mock('@/lib/storage/indexedDbStorage', () => ({
  indexedDbStorage: {
    import: vi.fn(),
    importZip: vi.fn(),
  },
}));

vi.mock('@/components/header/ExportDialog', () => ({
  ExportDialog: () => null,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('Header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens Settings with the mobile menu trigger as the return target', async () => {
    const user = userEvent.setup();
    const openSettings = vi.fn();
    render(<Header settingsOpen={false} onOpenSettings={openSettings} />);
    const menu = screen.getByRole('button', { name: 'Open menu' });
    await user.click(menu);
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }));
    await waitFor(() => expect(openSettings).toHaveBeenCalledWith(menu));
  });

  it('opens the notation guide from the mobile menu without DOM querying', async () => {
    const user = userEvent.setup();

    render(<Header settingsOpen={false} onOpenSettings={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    await user.click(screen.getByRole('menuitem', { name: /notation guide/i }));

    expect(await screen.findByText('Combo Notation Guide')).toBeTruthy();
  });

  it('rejects oversized import files before calling storage import', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    const { container } = render(<Header settingsOpen={false} onOpenSettings={vi.fn()} />);

    const input = container.querySelector(
      'input[type="file"][accept*="application/json"]',
    );
    expect(input).toBeTruthy();

    const file = new File(['{}'], 'backup.json', {
      type: 'application/json',
    });
    Object.defineProperty(file, 'size', {
      value: 500 * 1024 * 1024,
    });

    await user.upload(input as HTMLInputElement, file);

    expect(toast.error).toHaveBeenCalledWith(
      'Failed to import data: This JSON backup is too large to read safely. Choose a ZIP backup.',
    );
    expect(indexedDbStorage.import).not.toHaveBeenCalled();
  });

  it('passes selected import options to storage import', async () => {
    const user = userEvent.setup();
    const { container } = render(<Header settingsOpen={false} onOpenSettings={vi.fn()} />);

    await user.click(
      screen.getAllByRole('button', { name: /import data/i })[0],
    );
    await user.click(
      screen.getByRole('switch', { name: /include demo videos/i }),
    );
    await user.click(screen.getByRole('switch', { name: /replace settings/i }));
    await user.click(
      screen.getByRole('button', { name: /choose backup file/i }),
    );

    const input = container.querySelector(
      'input[type="file"][accept*="application/json"]',
    );
    expect(input).toBeTruthy();

    const file = new File(['{"version":1,"exported":"now"}'], 'backup.json', {
      type: 'application/json',
    });

    await user.upload(input as HTMLInputElement, file);

    expect(indexedDbStorage.import).toHaveBeenCalledWith(
      '{"version":1,"exported":"now"}',
      false,
      true,
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(toast.success).toHaveBeenCalledWith(
      'Data imported. Settings were replaced from backup.',
    );
  });

  it('shows zip import progress while importing a backup archive', async () => {
    const user = userEvent.setup();
    const { container } = render(<Header settingsOpen={false} onOpenSettings={vi.fn()} />);
    let resolveImport: (() => void) | undefined;

    vi.mocked(indexedDbStorage.importZip).mockImplementationOnce(
      async (_file, _includeVideos, _includeSettings, onProgress) => {
        onProgress?.({ phase: 'loading', current: 0, total: null });
        onProgress?.({ phase: 'videos', current: 1, total: 2 });
        await new Promise<void>((resolve) => {
          resolveImport = resolve;
        });
      },
    );

    await user.click(
      screen.getAllByRole('button', { name: /import data/i })[0],
    );
    await user.click(
      screen.getByRole('button', { name: /choose backup file/i }),
    );

    const input = container.querySelector(
      'input[type="file"][accept*="application/json"]',
    );
    expect(input).toBeTruthy();

    const file = new File(['zip-data'], 'backup.zip', {
      type: 'application/zip',
    });

    const uploadPromise = user.upload(input as HTMLInputElement, file);

    expect(await screen.findByText('Importing…')).toBeTruthy();
    expect(await screen.findByText('Importing video 1 of 2…')).toBeTruthy();

    resolveImport?.();
    await uploadPromise;
  });
});
