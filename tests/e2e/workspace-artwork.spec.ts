import { expect, test } from '@playwright/test';

test('previews artwork in the library and roster and carries the selected portrait into combos', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Export data', exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    await indexedDbStorage.games.add({ name: 'Alpha game', buttonLayout: ['A'], logoImage: '/src/assets/images/defaultGame.jpg?alpha-game' });
    const gameId = await indexedDbStorage.games.add({ name: 'Beta game', buttonLayout: ['A'], logoImage: '/src/assets/images/defaultCharacter.jpg?beta-game' });
    await indexedDbStorage.characters.add({ gameId, name: 'Alpha character', portraitImage: '/src/assets/images/defaultGame.jpg?alpha-character' });
    const characterId = await indexedDbStorage.characters.add({ gameId, name: 'Beta character', portraitImage: '/src/assets/images/defaultCharacter.jpg?beta-character', portraitPanX: 72 });
    await indexedDbStorage.combos.add({ characterId, name: 'Beta combo', notation: 'A', parsedNotation: [], tags: [] });
  });

  const artwork = page.locator('.workspace-artwork');
  const image = artwork.locator('[data-slot="cover-image"]');
  const artworkIs = (id: string) => expect(image).toHaveCSS('background-image', new RegExp(`\\?${id}"?\\)`));
  const heading = (name: string) => page.getByRole('heading', { name, exact: true });
  const switchToList = async () => {
    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expect(page.getByRole('menu')).toHaveCSS('border-top-left-radius', '4px');
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.keyboard.press('Escape');
  };

  await artworkIs('alpha-game');
  await expect(page.getByRole('button', { name: 'Add Game', exact: true })).toHaveCSS('border-top-left-radius', '4px');
  await expect(page.locator('[data-artwork-entry]').first()).toHaveCSS('border-top-left-radius', '8px');
  await heading('Beta game').hover();
  await artworkIs('beta-game');
  await expect(image).toHaveCSS('animation-name', 'none');
  const overlay = await artwork.evaluate(element => getComputedStyle(element, '::after').backgroundImage);
  expect(overlay).toContain('linear-gradient(90deg');
  expect(overlay).toContain('repeating-linear-gradient(153deg');
  await page.screenshot({ path: testInfo.outputPath('library-artwork.png') });

  await switchToList();
  await heading('Alpha game').hover();
  await artworkIs('alpha-game');
  await page.getByRole('button', { name: 'Edit Beta game', exact: true }).focus();
  await artworkIs('beta-game');
  await heading('Beta game').click();

  await artworkIs('alpha-character');
  await switchToList();
  await heading('Beta character').hover();
  await artworkIs('beta-character');
  await expect(image).toHaveCSS('background-position', '72% 50%');
  await heading('Beta character').click();
  await heading('Beta combo').hover();
  await expect(page.locator('.combo-card')).toHaveCSS('border-top-left-radius', '6px');
  await artworkIs('beta-character');
  await expect(image).toHaveCSS('background-position', '72% 50%');
});

test('persists the artwork preference across the library, roster and combo workspace', async ({ page }) => {
  await page.goto('/');
  const settingsButton = page.getByRole('button', { name: 'Settings', exact: true });
  await expect(settingsButton).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const gameId = await indexedDbStorage.games.add({ name: 'Artwork test game', buttonLayout: ['A'] });
    await indexedDbStorage.characters.add({ gameId, name: 'Artwork test character' });
  });
  const artwork = page.locator('.workspace-artwork');
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  const toggle = settings.getByRole('switch', { name: 'Artwork Background', exact: true });
  const closeSettings = () => settings.getByRole('button', { name: 'Done', exact: true }).click();

  await expect(artwork).toBeVisible();
  await settingsButton.click();
  await expect(toggle).toBeChecked();
  await toggle.click();
  await closeSettings();
  await expect(artwork).toHaveCount(0);
  await expect.poll(() => page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    return (await indexedDbStorage.settings.get()).showArtworkBackground;
  })).toBe(false);

  await page.reload();
  await settingsButton.click();
  await expect(toggle).not.toBeChecked();
  await closeSettings();
  await expect(artwork).toHaveCount(0);
  await page.getByRole('heading', { name: 'Artwork test game', exact: true }).click();
  await expect(artwork).toHaveCount(0);
  await page.getByRole('heading', { name: 'Artwork test character', exact: true }).click();
  await expect(page.getByRole('button', { name: /add.*combo/i }).first()).toBeVisible();
  await expect(artwork).toHaveCount(0);

  await settingsButton.click();
  await toggle.click();
  await closeSettings();
  await expect(artwork).toBeVisible();
});
