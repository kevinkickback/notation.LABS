import { expect, test } from '@playwright/test';

test('saves separator colors and game button edits without Apply', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Open menu' });
  await expect(menu).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/application/gameCommands.ts';
    const { createGame } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/application/gameCommands');
    await createGame({ name: 'Color settings test', notationProfile: 'standard', buttonLayout: ['LP', 'MP'], buttonColors: { LP: '#123456', MP: '#654321' } });
  });
  const settings = page.getByRole('region', { name: 'Settings', exact: true });
  const openColors = async () => {
    await menu.click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();
    await settings.getByRole('tab', { name: 'Colors' }).click();
  };
  await openColors();
  const separator = settings.getByRole('textbox', { name: 'Separator color hex' });
  const light = settings.getByRole('textbox', { name: 'LP button color hex' });
  const medium = settings.getByRole('textbox', { name: 'MP button color hex' });
  await separator.fill('#445566');
  await light.fill('#abcdef');
  await medium.fill('#123abc');
  await light.fill('invalid');
  await light.blur();
  await expect(light).toHaveValue('#abcdef');
  const buttonName = settings.getByRole('textbox', { name: 'Button name' });
  await buttonName.fill('HP');
  await buttonName.press('Enter');
  await expect(settings.getByRole('textbox', { name: 'HP button color hex' })).toBeVisible();
  await settings.getByRole('button', { name: 'Remove HP button' }).click();
  await expect(settings.getByRole('textbox', { name: 'HP button color hex' })).toHaveCount(0);
  await expect(settings.getByRole('button', { name: 'Apply Changes' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.reload();
  await openColors();
  await expect(separator).toHaveValue('#445566');
  await expect(light).toHaveValue('#abcdef');
  await expect(medium).toHaveValue('#123abc');
  await expect(settings.getByRole('textbox', { name: 'HP button color hex' })).toHaveCount(0);
  await settings.getByRole('button', { name: 'Reset to Defaults' }).click();
  await expect(light).not.toHaveValue('#abcdef');
  await expect(separator).not.toHaveValue('#445566');
});

test('uses the accent for Tekken attacks and keeps the button layout editable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const commandsPath = '/src/lib/application/comboCommands.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const { createCombo } = await import(/* @vite-ignore */ commandsPath) as typeof import('../../src/lib/application/comboCommands');
    await indexedDbStorage.settings.update({ accentColor: '#2b9944', displayMode: 'visual-icons', iconStyle: 'round' });
    const gameId = await indexedDbStorage.games.add({ name: 'Tekken fixture', notationProfile: 'tekken', buttonLayout: ['1', '2', '3', '4'], buttonColors: { '1': '#881122' } });
    const characterId = await indexedDbStorage.characters.add({ gameId, name: 'Tekken fighter' });
    await createCombo({ characterId, name: 'Tekken route', notation: '1+2', tags: [] });
  });
  await page.reload();

  await page.getByRole('button', { name: 'Edit Tekken fixture', exact: true }).click();
  const editGame = page.getByRole('dialog', { name: 'Edit Game', exact: true });
  await expect(editGame.getByRole('textbox', { name: /Button Layout/ })).toHaveValue('1, 2, 3, 4');
  await expect(editGame.getByRole('textbox', { name: 'Hex color for 1', exact: true })).toHaveCount(0);
  await editGame.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('region', { name: 'Settings', exact: true });
  await settings.getByRole('tab', { name: 'Colors' }).click();
  await expect(settings.getByText('Tekken buttons use your app accent color.', { exact: true })).toBeVisible();
  await expect(settings.getByRole('textbox', { name: '1 button color hex', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  await page.getByRole('heading', { name: 'Tekken fixture', exact: true }).click();
  await page.getByRole('heading', { name: 'Tekken fighter', exact: true }).click();
  const attack = page.getByRole('img', { name: 'Button 1, Left Punch', exact: true });
  await expect(attack).toHaveAttribute('width', '36');
  await expect(attack.locator('image')).toHaveAttribute('href', /stop-color%3A%232b9944/);
  await expect(attack.locator('circle, rect, path')).toHaveCount(0);
  await page.getByRole('button', { name: 'More options', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit Game Buttons', exact: true }).click();
  const buttons = page.getByRole('dialog', { name: 'Game Buttons — Tekken fixture', exact: true });
  await expect(buttons.getByRole('textbox', { name: 'Hex color for 1', exact: true })).toHaveCount(0);
  await buttons.getByRole('textbox', { name: 'Button name', exact: true }).fill('X');
  await buttons.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(buttons.getByRole('button', { name: 'Remove X', exact: true })).toBeVisible();
});
