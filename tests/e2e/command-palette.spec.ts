import { expect, test, type Page } from '@playwright/test';

async function runCommand(page: Page, title: string, query: string) {
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: title, exact: true });
  await expect(palette.getByRole('heading', { name: title, exact: true })).toContainText('//');
  const search = palette.getByRole('combobox', { name: 'Search commands' });
  await expect(search).toBeFocused();
  await search.fill(query);
  await expect(palette.getByRole('option')).toHaveCount(1);
  await search.press('Enter');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    await indexedDbStorage.games.add({ name: 'First game', buttonLayout: ['A'] });
    const gameId = await indexedDbStorage.games.add({ name: 'Second game', buttonLayout: Array.from({ length: 18 }, (_, index) => `B${index + 1}`), buttonColors: { B1: '#335577' } });
    await indexedDbStorage.characters.add({ gameId, name: 'Palette character' });
  });
  await expect(page.getByRole('heading', { name: 'Second game' })).toBeVisible();
});

test('picks the game for editors in the library and uses the current game on the roster', async ({ page }) => {
  const shortcut = page.getByRole('button', { name: 'Open command palette' });
  await shortcut.focus();
  await runCommand(page, 'Game Library commands', 'buttons');
  const games = page.getByRole('combobox', { name: 'Search games', exact: true });
  await games.fill('second');
  await games.press('Enter');
  const buttons = page.getByRole('dialog', { name: 'Button Colors — Second game' });
  await expect(buttons).toBeVisible();
  await expect(buttons.getByRole('heading')).toContainText('//');
  await expect(buttons.getByRole('button', { name: 'Close', exact: true })).toHaveCount(1);
  await expect(buttons.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 500 });
  const colors = buttons.getByRole('region', { name: 'Game button colors' });
  await expect.poll(() => colors.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
  const reset = buttons.getByRole('button', { name: 'Reset color for B1', exact: true });
  await expect(reset).toBeInViewport();
  await expect(buttons.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0);
  const color = colors.getByRole('textbox', { name: 'Hex color for B1', exact: true });
  await color.fill('#36a567');
  await color.press('Enter');
  await expect(colors.getByLabel('Choose color for B1', { exact: true })).toHaveValue('#36a567');
  await color.fill('#937f30');
  await color.press('Enter');
  await expect(colors.getByLabel('Choose color for B1', { exact: true })).toHaveValue('#937f30');
  const otherColor = colors.getByRole('textbox', { name: 'Hex color for B2', exact: true });
  await otherColor.fill('#2468ac');
  await otherColor.press('Enter');
  await expect(colors.getByLabel('Choose color for B2', { exact: true })).toHaveValue('#2468ac');
  await reset.hover();
  const accent = await buttons.getByRole('heading').locator('[aria-hidden="true"]').evaluate(element => getComputedStyle(element).color);
  await expect(reset).toHaveCSS('color', accent);
  await expect(reset).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await reset.click();
  await expect(color).toHaveValue('#335577');
  await expect(otherColor).toHaveValue('#2468ac');
  await color.fill('#3479a5');
  await color.press('Enter');
  await expect(colors.getByLabel('Choose color for B1', { exact: true })).toHaveValue('#3479a5');
  const newButton = buttons.getByRole('textbox', { name: 'Button name' });
  await newButton.fill('LP');
  await newButton.press('Enter');
  await expect(colors.getByRole('textbox', { name: 'Hex color for LP' })).toBeAttached();
  await expect(colors.getByRole('button', { name: 'Reset color for LP', exact: true })).toBeDisabled();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press('Escape');
  await expect(shortcut).toBeFocused();

  await runCommand(page, 'Game Library commands', 'game notes');
  await games.fill('second');
  await games.press('Enter');
  const libraryNotes = page.getByRole('textbox', { name: 'Game notes (optional)' });
  await expect(libraryNotes).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(shortcut).toBeFocused();

  await page.getByRole('heading', { name: 'Second game' }).click();
  await expect(page.getByRole('heading', { name: 'Characters' })).toBeVisible();
  await runCommand(page, 'Character commands', 'game notes');
  const notebook = page.getByRole('dialog', { name: 'Second game Notebook' });
  const notes = notebook.getByRole('textbox', { name: 'Note', exact: true });
  await expect(notes).toBeFocused();
  await notes.fill('Practice the opening round.');
  await notebook.getByRole('button', { name: 'Save Note' }).click();
  await expect(notebook.getByText('Practice the opening round.')).toBeVisible();
  await runCommand(page, 'Character commands', 'buttons');
  await expect(buttons).toBeVisible();
  await expect(color).toHaveValue('#3479a5');
  await expect(colors.getByRole('textbox', { name: 'Hex color for LP' })).toBeAttached();
  await colors.getByRole('button', { name: 'Remove LP' }).click();
  await expect(colors.getByRole('textbox', { name: 'Hex color for LP' })).toHaveCount(0);
  await color.fill('#224466');
  await color.press('Enter');
  await expect(colors.getByLabel('Choose color for B1', { exact: true })).toHaveValue('#224466');
  await reset.click();
  await expect(color).toHaveValue('#3479a5');
  await expect(colors.getByRole('textbox', { name: 'Hex color for LP' })).toHaveCount(0);
});

test('opens character notes and adds and edits a resource from the combo page', async ({ page }) => {
  await page.route('https://www.google.com/s2/favicons**', route => route.abort());
  await page.getByRole('heading', { name: 'Second game' }).click();
  await page.getByRole('heading', { name: 'Palette character' }).click();
  await expect(page.getByRole('heading', { name: 'Palette character', level: 2 })).toBeVisible();
  const notebook = page.getByRole('dialog', { name: 'Palette character Notebook' });
  await expect(notebook).toBeHidden();
  await runCommand(page, 'Combo commands', 'open notes & resources');
  await expect(notebook.getByRole('tab', { name: 'Notes', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(notebook.getByRole('textbox', { name: 'Note', exact: true })).toHaveCount(0);
  await notebook.getByRole('tab', { name: /Resources/ }).click();
  await runCommand(page, 'Combo commands', 'open notes & resources');
  await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveCount(0);
  await expect(notebook.getByRole('tab', { name: /Resources/ })).toHaveAttribute('aria-selected', 'true');
  await expect(notebook.getByRole('textbox', { name: 'URL', exact: true })).toHaveCount(0);
  await runCommand(page, 'Combo commands', 'character notes');
  await expect(notebook.getByRole('textbox', { name: 'Note', exact: true })).toBeFocused();

  await runCommand(page, 'Combo commands', 'add link');
  const url = notebook.getByRole('textbox', { name: 'URL', exact: true });
  const label = notebook.getByRole('textbox', { name: 'Label (optional)' });
  await expect(url).toBeFocused();
  await url.fill('https://example.com/frame-data');
  await label.fill('Frame data');
  await notebook.getByRole('button', { name: 'Add resource', exact: true }).click();
  await expect(notebook.getByRole('link', { name: /Frame data/ })).toBeVisible();

  await runCommand(page, 'Combo commands', 'add resource');
  await url.fill('https://example.com/unfinished');
  await runCommand(page, 'Combo commands', 'edit resource');
  const resources = page.getByRole('combobox', { name: 'Search resources' });
  await resources.fill('frame');
  await resources.press('Enter');
  await expect(page.getByText('Save or cancel the current resource edit first.')).toBeVisible();
  await expect(url).toHaveValue('https://example.com/unfinished');
  await notebook.getByRole('button', { name: 'Cancel', exact: true }).click();

  await runCommand(page, 'Combo commands', 'edit resource');
  await resources.fill('frame');
  await resources.press('Enter');
  await expect(url).toBeFocused();
  await expect(url).toHaveValue('https://example.com/frame-data');
  await label.fill('Updated frame data');
  await notebook.getByRole('button', { name: 'Save resource' }).click();
  await expect(notebook.getByRole('link', { name: /Updated frame data/ })).toBeVisible();
});

test('watches a demo, duplicates a combo, and enters selection mode from the palette', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({
    contentType: 'text/html',
    body: '<p>Demo video</p>',
  }));
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const character = (await indexedDbStorage.characters.getAll()).find(item => item.name === 'Palette character');
    if (!character) throw new Error('Palette character is missing');
    const combo = { characterId: character.id, notation: 'B1', parsedNotation: [], tags: [] };
    await indexedDbStorage.combos.add({ ...combo, name: 'Practice route' });
    await indexedDbStorage.combos.add({
      ...combo,
      name: 'Demo route',
      demoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });
  });
  await page.getByRole('heading', { name: 'Second game', exact: true }).click();
  await page.getByRole('heading', { name: 'Palette character', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Demo route', exact: true })).toBeVisible();

  await runCommand(page, 'Combo commands', 'watch demo');
  const watchPicker = page.getByRole('dialog', { name: 'Watch demo', exact: true });
  await expect(watchPicker.getByRole('option')).toHaveText(['Demo route']);
  await watchPicker.getByRole('combobox', { name: 'Search combos' }).press('Enter');
  const player = page.getByRole('dialog', { name: 'Demo route — Demo', exact: true });
  await expect(player).toBeVisible();
  await expect(player.locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  await page.keyboard.press('Escape');
  await expect(player).toBeHidden();
  await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveCount(0);

  await runCommand(page, 'Combo commands', 'duplicate combo');
  const copySearch = page.getByRole('combobox', { name: 'Search combos' });
  await copySearch.fill('practice');
  await copySearch.press('Enter');
  await expect(page.getByRole('article', { name: 'Practice route (copy)', exact: true })).toBeVisible();

  await runCommand(page, 'Combo commands', 'select combos');
  await page.getByRole('checkbox', { name: 'Select Practice route (copy)', exact: true }).check();
  const controls = page.getByRole('region', { name: 'Combo controls' });
  await expect(controls.getByText('1 selected', { exact: true })).toBeVisible();
  await controls.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Select Practice route (copy)', exact: true })).toHaveCount(0);
});
