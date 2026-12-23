import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComboFormDialog } from '@/components/combo/ComboFormDialog';
import { SettingsPresentationProvider } from '@/context/SettingsPresentation';
import { createCombo, updateCombo } from '@/lib/application/comboCommands';
import { DEFAULT_SETTINGS } from '@/lib/defaults';
import type { Game, Character, Combo } from '@/lib/types';

vi.mock('@/lib/application/comboCommands', () => ({
  createCombo: vi.fn().mockResolvedValue('new-combo-id'),
  updateCombo: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/storage/indexedDbStorage', () => ({
  getLocalVideoId: (demoUrl?: string) => {
    if (!demoUrl?.startsWith('local:')) return null;
    return demoUrl.slice('local:'.length) || null;
  },
  generateId: vi.fn(() => 'mock-video-id'),
  indexedDbStorage: {
    combos: {
      add: vi.fn().mockResolvedValue('new-combo-id'),
      addWithVideo: vi.fn().mockResolvedValue('new-combo-id'),
      update: vi.fn().mockResolvedValue(undefined),
      updateWithVideo: vi.fn().mockResolvedValue(undefined),
    },
    demoVideos: { add: vi.fn(), delete: vi.fn() },
    settings: {
      get: vi.fn().mockResolvedValue({
        colorTheme: 'dark',
        fontFamily: 'system-ui',
        notationColors: { direction: '#fff', separator: '#ccc' },
        displayMode: 'colored-text',
        iconStyle: 'round',
        comboScale: 1,
        autoUpdate: true,
        confirmBeforeDelete: true,
        videoPlayerSize: 'lg',
        gameCardSize: 180,
        characterCardSize: 180,
      }),
    },
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));

const mockGame: Game = {
  id: 'game-1',
  name: 'Street Fighter 6',
  buttonLayout: ['L', 'M', 'H', 'S'],
  notationProfile: 'standard',
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const mockCharacter: Character = {
  id: 'char-1',
  gameId: 'game-1',
  name: 'Ryu',
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const mockCombo: Combo = {
  id: 'combo-1',
  characterId: 'char-1',
  name: 'BnB Corner',
  notation: '5L > 5M > 236H',
  parsedNotation: [],
  difficulty: 3,
  damage: '4200',
  meterCost: '1 bar',
  tags: ['corner', 'bnb'],
  sortOrder: 0,
  outdated: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

describe('ComboFormDialog', () => {
  it('merges legacy case variants, excludes selected suggestions, and reuses existing tag spelling', async () => {
    const user = userEvent.setup();
    render(<ComboFormDialog open onOpenChange={() => {}} game={mockGame} character={mockCharacter}
      editingCombo={{ ...mockCombo, tags: ['BnB', 'bnb', 'Corner'] }} allTags={['BnB', 'BNB', 'corner', 'Meterless', 'meterless']} />);
    expect(screen.getAllByRole('button', { name: /^Remove tag:/ })).toHaveLength(2);
    const input = screen.getByLabelText('Tags');
    const suggestions = document.getElementById(input.getAttribute('list') ?? '');
    expect(Array.from(suggestions?.querySelectorAll('option') ?? []).map(option => option.value)).toEqual(['Meterless']);
    await user.type(input, 'bNB{Enter}');
    expect(screen.getAllByRole('button', { name: /^Remove tag:/ })).toHaveLength(2);
    await user.type(input, 'METERLESS{Enter}');
    expect(screen.getByRole('button', { name: 'Remove tag: Meterless' })).not.toBeNull();
    await user.type(input, 'meterless,');
    await user.type(input, 'BnB');
    await user.tab();
    expect(screen.getAllByRole('button', { name: /^Remove tag:/ })).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Update Combo' }));
    expect(updateCombo).toHaveBeenCalledWith(mockCombo.id, expect.objectContaining({ tags: ['BnB', 'Corner', 'Meterless'] }), undefined);
  });

  it('does not save the previous YouTube title after changing its URL', async () => {
    render(<ComboFormDialog open onOpenChange={() => {}} game={mockGame} character={mockCharacter} editingCombo={{ ...mockCombo, demoUrl: 'https://youtu.be/dQw4w9WgXcQ', demoVideoTitle: 'Previous demo' }} allTags={[]} />);
    fireEvent.change(screen.getByLabelText('Video Demo'), { target: { value: 'https://youtu.be/abcdefghijk' } });
    await act(async () => fireEvent.submit(screen.getByRole('button', { name: 'Update Combo' }).closest('form') as HTMLFormElement));
    expect(updateCombo).toHaveBeenCalledWith(mockCombo.id, expect.objectContaining({ demoUrl: 'https://youtu.be/abcdefghijk', demoVideoTitle: undefined }), undefined);
  });

  it('discards a pending video selection after closing and reopening without reading its bytes', async () => {
    const props = { onOpenChange: () => {}, game: mockGame, character: mockCharacter, editingCombo: null, allTags: [] };
    const { rerender } = render(<ComboFormDialog open {...props} />);
    const readBytes = vi.fn();
    const file = Object.assign(new File([new Uint8Array([1, 2, 3])], 'outdated.mp4', { type: 'video/mp4' }), { arrayBuffer: readBytes });
    fireEvent.change(document.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [file] } });
    rerender(<ComboFormDialog open={false} {...props} />);
    rerender(<ComboFormDialog open {...props} />);
    await act(async () => { await Promise.resolve(); });
    expect(readBytes).not.toHaveBeenCalled();
    expect(screen.queryByText('outdated.mp4')).toBeNull();
    expect((screen.getByLabelText('Video Demo') as HTMLInputElement).value).toBe('');
  });
  const onOpenChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses field labels without redundant section headings and marks required fields', () => {
    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={null}
        allTags={['corner', 'bnb']}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Add Combo for Ryu' })).not.toBeNull();
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    expect(screen.getByLabelText('Video Demo')).not.toBeNull();
    expect(screen.getByLabelText('Description')).not.toBeNull();
    expect(screen.getAllByText('Required')).toHaveLength(2);
    expect(screen.getByLabelText('Combo Name').hasAttribute('required')).toBe(
      true,
    );
    expect(screen.getByLabelText('Notation').hasAttribute('required')).toBe(
      true,
    );
  });

  it('populates form fields when editing an existing combo', () => {
    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={mockCombo}
        allTags={['corner', 'bnb']}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Edit Combo for Ryu' })).not.toBeNull();
    expect(screen.getByDisplayValue('BnB Corner')).not.toBeNull();
    expect(screen.getByDisplayValue('5L > 5M > 236H')).not.toBeNull();
    expect(screen.getByDisplayValue('4200')).not.toBeNull();
    expect(screen.getByDisplayValue('1 bar')).not.toBeNull();
  });

  it('shows available button layout from the game', () => {
    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={null}
        allTags={[]}
      />,
    );
    expect(screen.getByText('L')).not.toBeNull();
    expect(screen.getByText('M')).not.toBeNull();
    expect(screen.getByText('H')).not.toBeNull();
    expect(screen.getByText('S')).not.toBeNull();
  });

  it.each(['visual-icons', 'colored-text'] as const)(
    'renders available buttons with the selected shape and scale in %s mode',
    (displayMode) => {
      render(
        <SettingsPresentationProvider
          settings={{
            ...DEFAULT_SETTINGS,
            displayMode,
            iconStyle: 'square',
            comboScale: 1.25,
          }}
          actions={{
            setSettings: async () => true,
            setSetting: async () => true,
            setNotesPanelOpen: async () => {},
          }}
        >
          <ComboFormDialog
            open={true}
            onOpenChange={onOpenChange}
            game={mockGame}
            character={mockCharacter}
            editingCombo={null}
            allTags={[]}
          />
        </SettingsPresentationProvider>,
      );
      const buttonIcon = screen.getByRole('img', { name: /^Button L$/ });
      expect(buttonIcon.querySelector('rect')).not.toBeNull();
      expect(buttonIcon.getAttribute('width')).toBe('30');
    },
  );

  it('associates the Markdown hint with the description field', () => {
    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={null}
        allTags={[]}
      />,
    );

    const description = screen.getByLabelText('Description');
    const helpId = description.getAttribute('aria-describedby');

    expect(helpId).not.toBeNull();
    expect(document.getElementById(helpId ?? '')?.textContent).toMatch(
      /markdown supported/i,
    );
  });

  it('uses native validation when submitting without name and notation', async () => {
    const user = userEvent.setup();

    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={null}
        allTags={[]}
      />,
    );

    await user.click(screen.getByRole('button', { name: /add combo/i }));
    expect(
      (screen.getByLabelText('Combo Name') as HTMLInputElement).checkValidity(),
    ).toBe(false);
    expect(
      (screen.getByLabelText('Notation') as HTMLTextAreaElement).checkValidity(),
    ).toBe(false);
  });

  it('calls onOpenChange(false) when Cancel is clicked', async () => {
    const user = userEvent.setup();

    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={null}
        allTags={[]}
      />,
    );

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('submits a new combo with filled fields', async () => {
    const user = userEvent.setup();

    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={null}
        allTags={[]}
      />,
    );

    await user.type(screen.getByLabelText(/combo name/i), 'New Combo');
    await user.type(screen.getByLabelText(/notation/i), '5L > 5H');
    await user.type(screen.getByLabelText(/damage/i), '3000');

    await user.click(screen.getByRole('button', { name: /add combo/i }));

    expect(createCombo).toHaveBeenCalledWith(
      expect.objectContaining({
        characterId: 'char-1',
        name: 'New Combo',
        notation: '5L > 5H',
        damage: '3000',
      }),
      undefined,
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('keeps an uploaded video pending until the combo is submitted', async () => {
    const user = userEvent.setup();
    const { indexedDbStorage } = await import('@/lib/storage/indexedDbStorage');
    render(
      <ComboFormDialog
        open={true}
        onOpenChange={onOpenChange}
        game={mockGame}
        character={mockCharacter}
        editingCombo={null}
        allTags={[]}
      />,
    );
    const input = document.querySelector<HTMLInputElement>(
      'input[type="file"]',
    );
    expect(input).not.toBeNull();
    const file = {
      name: 'demo.mp4',
      size: 3,
      type: 'video/mp4',
      arrayBuffer: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3]).buffer),
    } as unknown as File;

    fireEvent.change(input as HTMLInputElement, {
      target: { files: [file] },
    });
    await screen.findByText('demo.mp4');

    expect(indexedDbStorage.demoVideos.add).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(createCombo).not.toHaveBeenCalled();
  });
});
