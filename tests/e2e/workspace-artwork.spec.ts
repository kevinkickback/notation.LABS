import { expect, type Locator, test } from '@playwright/test';

test('keeps portrait games and both character card orientations with the new artwork styling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const gameId = await indexedDbStorage.games.add({ name: 'Street Fighter 6', buttonLayout: ['LP'] });
    await indexedDbStorage.games.add({ name: 'Street Fighter III: 3rd Strike Tournament Edition', buttonLayout: ['LP'] });
    await indexedDbStorage.characters.add({ gameId, name: 'Ryu', portraitOrientation: 'landscape' });
    await indexedDbStorage.characters.add({
      gameId, name: 'Chun-Li, World Warrior Tournament Edition — Anniversary Roster', portraitOrientation: 'portrait',
      portraitImage: '/src/assets/images/defaultCharacter.jpg', portraitPanX: 72,
    });
  });
  const card = (name: string) => page.locator('[data-artwork-entry]').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });
  const expectAlignedCaptions = async (short: Locator, long: Locator) => {
    const readCaption = (tile: Locator) => tile.locator('.grid-card-caption').evaluate((caption) => {
      const title = caption.querySelector('h3')!;
      const range = document.createRange();
      range.selectNodeContents(title);
      return {
        height: caption.getBoundingClientRect().height,
        titleHeight: title.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(getComputedStyle(title).lineHeight),
        lines: range.getClientRects().length,
      };
    });
    const [oneLine, multipleLines] = await Promise.all([readCaption(short), readCaption(long)]);
    expect(oneLine.lines).toBe(1);
    expect(multipleLines.lines).toBeGreaterThan(1);
    expect(oneLine.titleHeight).toBeCloseTo(oneLine.lineHeight * 2);
    expect(multipleLines.titleHeight).toBeCloseTo(multipleLines.lineHeight * 2);
    expect(oneLine.height).toBeCloseTo(multipleLines.height);
    await expect(short.locator('.grid-card-caption')).toHaveCSS('background-image', /linear-gradient.*0\.88.*0\.96/);
  };
  const game = card('Street Fighter 6');
  const background = page.locator('.workspace-artwork-placeholder');
  const expectMatchingPlaceholder = async (tile: Locator, name: string) => {
    const placeholder = tile.locator('.grid-card-fallback');
    await expect(background).toHaveText(name);
    await expect(background).toHaveAttribute(
      'data-artwork-tone',
      (await placeholder.getAttribute('data-artwork-tone'))!,
    );
    const gradient = await placeholder.evaluate((element) => getComputedStyle(element).backgroundImage);
    await expect(background).toHaveCSS('background-image', gradient);
    await expect(background).toHaveCSS('animation-name', 'none');
  };
  await expect(game).toHaveCSS('aspect-ratio', '3 / 4');
  await expect(game.locator('.grid-card-fallback')).toHaveText('SF6');
  await expectMatchingPlaceholder(game, 'SF6');
  await expect(game.getByText('2 characters')).toBeVisible();
  await expectAlignedCaptions(game, card('Street Fighter III: 3rd Strike Tournament Edition'));
  await game.click();
  await expect(card('Ryu')).toHaveCSS('aspect-ratio', '4 / 3');
  await expect(card('Ryu').locator('.grid-card-fallback')).toHaveText('RYU');
  const portrait = card('Chun-Li, World Warrior Tournament Edition — Anniversary Roster');
  await expect(portrait).toHaveCSS('aspect-ratio', '3 / 4');
  await expect(portrait.locator('[data-slot="cover-image"]')).toHaveCSS('background-position', '72% 50%');
  await expectAlignedCaptions(card('Ryu'), portrait);
  await page.setViewportSize({ width: 430, height: 680 });
  await expectAlignedCaptions(card('Ryu'), portrait);
  await page.setViewportSize({ width: 1280, height: 800 });
  await card('Ryu').hover();
  await expectMatchingPlaceholder(card('Ryu'), 'RYU');
  await portrait.hover();
  await expect(background).toHaveCount(0);
  await expect(page.locator('.workspace-artwork [data-slot="cover-image"]')).toHaveCSS('background-position', '72% 50%');
  await card('Ryu').click();
  await expect(page.getByRole('heading', { name: 'Combos' })).toBeVisible();
  await expect(background).toHaveText('RYU');
});

test('animates games in Grid and List and honors reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async () => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      const kind = this.getAttribute('data-library-motion') === 'delete' ? 'gameDelete'
        : this.hasAttribute('data-game-exit') ? 'gameExit'
        : this.classList.contains('favorite-star') ? 'gameFavorite'
        : this.hasAttribute('data-artwork-entry') && Array.isArray(keyframes) && keyframes[0]?.opacity === 0 ? 'gameReturn' : undefined;
      if (kind) {
        const data = document.documentElement.dataset;
        data[kind] = String(Number(data[kind] ?? 0) + 1);
      }
      return animate.call(this, keyframes, options);
    };
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    await indexedDbStorage.games.add({ name: 'Alpha motion', buttonLayout: ['A'] });
    await indexedDbStorage.games.add({ name: 'Alpine motion', buttonLayout: ['A'] });
  });
  const controls = page.getByRole('region', { name: 'Game library controls' });
  const search = controls.getByRole('searchbox', { name: 'Search games' });
  const beta = page.getByRole('heading', { name: 'Alpine motion', exact: true });
  const betaCard = page.locator('[data-artwork-entry]').filter({ has: beta });
  const favorite = page.getByRole('button', { name: 'Add to favorites: Alpine motion' });
  const unfavorite = page.getByRole('button', { name: 'Remove from favorites: Alpine motion' });
  const root = page.locator('html');
  await expect(search).toHaveAttribute('placeholder', 'Search 2 games...');
  await expect(controls).toHaveCSS('backdrop-filter', /blur/);

  for (const view of ['Grid', 'List']) {
    if (view === 'List') {
      await controls.getByRole('button', { name: 'More library actions', exact: true }).click();
      await page.getByRole('menuitem', { name: 'List view', exact: true }).click();
      await expect(page.getByRole('menu')).toBeHidden();
    }
    await beta.hover();
    await expect(betaCard).toHaveCSS('scale', view === 'Grid' ? '1.03' : '1.01');
    await favorite.click();
    await expect(unfavorite).toBeVisible();
    await unfavorite.click();
    await expect(root).toHaveAttribute('data-game-favorite', view === 'Grid' ? '2' : '4');
    await search.fill('Alph');
    await expect(beta).toHaveCount(0);
    await expect(root).toHaveAttribute('data-game-exit', view === 'Grid' ? '1' : '2');
    await expect(page.locator('main [data-game-exit]')).toHaveCount(0);
    await search.press('Backspace');
    await expect(beta).toBeVisible();
    await expect(root).toHaveAttribute('data-game-return', view === 'Grid' ? '1' : '2');
    await search.clear();
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await beta.hover();
  await expect(betaCard).toHaveCSS('scale', 'none');
  await favorite.click();
  await expect(unfavorite).toBeVisible();
  await search.fill('Alpha');
  await expect(beta).toHaveCount(0);
  await expect(root).toHaveAttribute('data-game-favorite', '4');
  await expect(root).toHaveAttribute('data-game-exit', '2');
  await expect(root).toHaveAttribute('data-game-return', '2');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await search.clear();
  const deleteGame = page.getByRole('button', { name: 'Delete Alpine motion', exact: true });
  const confirmation = page.getByRole('alertdialog', { name: 'Delete Alpine motion?' });
  await beta.hover();
  await deleteGame.click();
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(beta).toBeVisible();
  await expect(root).not.toHaveAttribute('data-game-delete', '1');
  await beta.hover();
  await deleteGame.click();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(beta).toHaveCount(0);
  await expect(root).toHaveAttribute('data-game-delete', '1');
  await expect(search).toHaveAttribute('placeholder', 'Search 1 game...');
});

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
  const switchToList = async (library = false) => {
    await page.getByRole('button', { name: library ? 'More library actions' : 'More options', exact: true }).click();
    await expect(page.getByRole('menu')).toHaveCSS('border-top-left-radius', '4px');
    await page.getByRole('menuitem', { name: 'List view', exact: true }).click();
    await expect(page.getByRole('menu')).toBeHidden();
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

  await switchToList(true);
  await heading('Alpha game').hover();
  await artworkIs('alpha-game');
  await page.getByRole('button', { name: 'Edit Beta game', exact: true }).focus();
  await artworkIs('beta-game');
  await heading('Beta game').click();

  await expect(heading('Characters')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Character controls' })).toHaveCSS('backdrop-filter', /blur/);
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
  const settings = page.getByRole('region', { name: 'Settings', exact: true });
  const toggle = settings.getByRole('switch', { name: 'Artwork Background', exact: true });
  const closeSettings = () => page.getByRole('button', { name: 'Back', exact: true }).click();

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
