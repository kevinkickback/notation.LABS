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
