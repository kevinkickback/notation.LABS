import { expect, test, type Page } from '@playwright/test';
import { textContrast } from '../helpers/contrast';

async function addGame(
  page: Page,
  name: string,
  notationProfile?: 'NRS' | 'Tekken',
): Promise<void> {
  await page
    .getByRole('button', { name: /add your first game|add game/i })
    .first()
    .click();

  const editor = page.getByRole('dialog', { name: 'Add New Game', exact: true });
  await expect(editor).toBeVisible();
  await editor.getByLabel(/game name/i).fill(name);
  if (notationProfile) {
    await editor.getByRole('button', { name: notationProfile }).click();
  }
  await editor.getByRole('button', { name: /^add game$/i }).click();
  await expect(editor).toBeHidden();

  await expect(page.locator('h3', { hasText: name }).first()).toBeVisible();
}

async function addCharacter(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: /add character/i }).click();

  await expect(page.getByText(/add character to/i)).toBeVisible();
  await page.getByLabel(/character name/i).fill(name);
  await page.getByRole('button', { name: /^add character$/i }).click();

  await expect(page.locator('h3', { hasText: name }).first()).toBeVisible();
}

async function addCombo(
  page: Page,
  name: string,
  notation: string,
  tags: string[] = [],
): Promise<void> {
  await page.getByRole('button', { name: /add combo/i }).click();

  await expect(page.getByText(/add combo for/i)).toBeVisible();
  await page.getByLabel(/combo name/i).fill(name);
  await page
    .getByRole('textbox', { name: 'Notation', exact: true })
    .fill(notation);
  for (const tag of tags) {
    const input = page.getByLabel('Tags', { exact: true });
    await input.fill(tag);
    await input.press('Enter');
  }
  await page.getByRole('button', { name: /^add combo$/i }).click();

  await expect(page.locator('h3', { hasText: name }).first()).toBeVisible();
}

test('uses the selected notation mode for available buttons and combo previews in both editors', async ({ page }) => {
  await navigateToComboView(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('region', { name: 'Settings', exact: true });
  await settings.getByRole('tab', { name: 'Notation', exact: true }).click();
  await settings.getByRole('radio', { name: /Visual Icons/ }).click();
  await settings.getByRole('radiogroup', { name: 'Button Style' }).getByText('Square', { exact: true }).click();
  await settings.getByRole('radio', { name: 'Connected', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  await page.getByRole('button', { name: 'Add Combo', exact: true }).click();
  const add = page.getByRole('dialog', { name: /add combo for/i });
  await expect(add.getByRole('heading', { name: /add combo for/i })).toContainText('//');
  const addButtons = add.getByText('Available buttons:', { exact: true }).locator('..');
  await expect(addButtons.getByRole('img', { name: 'Button L', exact: true })).toBeVisible();
  await expect(addButtons.getByRole('img', { name: 'Button L', exact: true }).locator('rect[stroke="currentColor"]')).toBeVisible();
  await add.getByLabel('Combo Name').fill('Preview mode');
  const notation = '6L~5M+5H > 2L |> 5M';
  const addNotation = add.getByRole('textbox', { name: 'Notation', exact: true });
  await addNotation.fill(notation);
  await expect(addNotation).toHaveCSS('font-variant-ligatures', 'none');
  await expect(add.locator('.combo-connected-tile')).toHaveCount(3);
  await add.getByRole('button', { name: 'Add Combo', exact: true }).click();

  await page.getByRole('button', { name: /edit combo/i }).click();
  const edit = page.getByRole('dialog', { name: /edit combo/i });
  await expect(edit.getByRole('heading', { name: /edit combo for/i })).toContainText('//');
  const editButtons = edit.getByText('Available buttons:', { exact: true }).locator('..');
  await expect(editButtons.getByRole('img', { name: 'Button L', exact: true })).toBeVisible();
  await expect(editButtons.getByRole('img', { name: 'Button L', exact: true }).locator('rect[stroke="currentColor"]')).toBeVisible();
  const editNotation = edit.getByRole('textbox', { name: 'Notation', exact: true });
  await expect(editNotation).toHaveValue(notation);
  await expect(editNotation).toHaveCSS('font-variant-ligatures', 'none');
  await expect(edit.locator('.combo-connected-tile')).toHaveCount(3);
  await expect(edit.getByRole('img', { name: 'Chain', exact: true })).toBeVisible();
  await expect(edit.getByRole('img', { name: 'Landing', exact: true })).toBeVisible();
});

test('scrolls long combo previews without spreading out the editor fields', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await navigateToComboView(page);
  await addCombo(page, 'Long route', '5L > 2M');
  await page.getByRole('button', { name: 'More options', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Icon notation', exact: true }).click();
  await page.getByRole('button', { name: 'Edit combo', exact: true }).click();
  const editor = page.getByRole('dialog', { name: /edit combo for/i });
  const notation = editor.getByRole('textbox', { name: 'Notation', exact: true });
  const preview = editor.getByRole('region', { name: 'Combo preview' });
  const video = editor.getByText('Video Demo', { exact: true });
  const description = editor.getByRole('textbox', { name: 'Description', exact: true });
  const measureFields = async () => {
    const body = await editor.locator('[data-slot="dialog-body"]').boundingBox();
    const videoBox = await video.boundingBox();
    const descriptionBox = await description.boundingBox();
    if (!body || !videoBox || !descriptionBox) throw new Error('Missing editor fields');
    return [videoBox.y - body.y, descriptionBox.y - videoBox.y];
  };
  const compactSpacing = await measureFields();
  await notation.fill(Array.from({ length: 40 }, () => '5L > 236H').join(' > '));
  await expect.poll(() => preview.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(100);
  const expandedSpacing = await measureFields();
  for (const [index, spacing] of expandedSpacing.entries()) {
    expect(Math.abs(spacing - compactSpacing[index])).toBeLessThanOrEqual(1);
  }
  await expect(description).toBeInViewport();
  await expect(preview).toHaveAttribute('tabindex', '0');
  await notation.press('Tab');
  await expect(preview).toBeFocused();
  await preview.press('End');
  await expect.poll(() => preview.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await expect(editor.getByRole('button', { name: 'Update Combo', exact: true })).toBeInViewport();

  await page.setViewportSize({ width: 375, height: 650 });
  await expect.poll(() => preview.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(100);
  await description.fill('Still editable on a narrow window');
  await expect(description).toHaveValue('Still editable on a narrow window');
  await expect(editor.getByRole('button', { name: 'Update Combo', exact: true })).toBeInViewport();
});

test('keeps every direction of a wide motion visible in the connected preview', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 650 });
  await navigateToComboView(page);
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    await indexedDbStorage.settings.update({
      displayMode: 'visual-icons',
      iconSeparatorStyle: 'connected',
      motionIconStyle: 'arrows',
    });
  });

  await page.getByRole('button', { name: 'Add Combo', exact: true }).click();
  const editor = page.getByRole('dialog', { name: /add combo for/i });
  await editor.getByRole('textbox', { name: 'Notation', exact: true }).fill('1080H > j.H');
  const tile = editor.locator('.combo-connected-tile').first();
  const arrows = tile.locator('img');
  await expect(arrows).toHaveCount(24);
  const layout = await arrows.evaluateAll(images => {
    const parent = images[0].closest('.combo-connected-tile');
    if (!parent) throw new Error('Missing motion tile');
    const tileBounds = parent.getBoundingClientRect();
    const style = getComputedStyle(parent);
    const left = tileBounds.left + Number.parseFloat(style.paddingLeft);
    const right = tileBounds.right - Number.parseFloat(style.paddingRight);
    const bounds = images.map(image => image.getBoundingClientRect());
    return {
      allWithinTile: bounds.every(box => box.width > 0 && box.left >= left - 1 && box.right <= right + 1),
      rowCount: new Set(bounds.map(box => box.top)).size,
    };
  });
  expect(layout.allWithinTile).toBe(true);
  expect(layout.rowCount).toBeGreaterThan(1);
});

async function navigateToComboView(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /notation/i })).toBeVisible();

  await addGame(page, 'E2E Fighter Game');
  await page.locator('h3', { hasText: 'E2E Fighter Game' }).first().click();

  await addCharacter(page, 'E2E Hero');
  await page.locator('h3', { hasText: 'E2E Hero' }).first().click();

  await expect(page.getByRole('button', { name: /add combo/i })).toBeVisible();
}

test.describe('Core E2E Flows', () => {
  test('keeps the game form usable at the minimum desktop window size', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 800, height: 600 });
    await page.goto('/');
    await page
      .getByRole('button', { name: /add your first game|add game/i })
      .first()
      .click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('button', { name: /^add game$/i })).toBeVisible();

    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(600);
  });

  test('creates game, character, and combo then filters combos', async ({
    page,
  }) => {
    await navigateToComboView(page);

    await addCombo(page, 'BnB Starter', '5L > 5M > 236H', ['BnB', 'bnb']);
    await addCombo(page, 'Anti Air Route', '2H > 623M', ['bNB']);

    const search = page.getByRole('searchbox', { name: 'Search combos' });
    await search.fill('Anti Air');

    await expect(
      page.locator('h3', { hasText: 'Anti Air Route' }).first(),
    ).toBeVisible();
    await expect(page.locator('h3', { hasText: 'BnB Starter' })).toHaveCount(0);
    await search.clear();

    // Older libraries and imports can contain different spellings and duplicates.
    const savedTags = await page.evaluate(async () => {
      const path = '/src/lib/storage/indexedDbStorage.ts';
      const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
      const combos = await indexedDbStorage.combos.getAll();
      const first = combos.find(combo => combo.name === 'BnB Starter');
      const second = combos.find(combo => combo.name === 'Anti Air Route');
      if (!first || !second) throw new Error('Missing saved tag fixtures');
      await indexedDbStorage.combos.update(second.id, { tags: ['BNB', 'bnb'] });
      return [first.tags, second.tags];
    });
    expect(savedTags).toEqual([['BnB'], ['BnB']]);
    await page.reload();
    await page.locator('h3', { hasText: 'E2E Fighter Game' }).click();
    await page.locator('h3', { hasText: 'E2E Hero' }).click();
    const legacy = page.getByRole('article', { name: 'Anti Air Route', exact: true });
    await expect(legacy.getByRole('button', { name: /^Filter by/ })).toHaveCount(1);
    const originalTag = page.getByRole('article', { name: 'BnB Starter', exact: true }).getByRole('button', { name: 'Filter by BnB', exact: true });
    const originalColor = await originalTag.evaluate(element => getComputedStyle(element).color);
    expect(await legacy.getByRole('button', { name: 'Filter by BNB', exact: true }).evaluate(element => getComputedStyle(element).color)).toBe(originalColor);
    await legacy.getByRole('button', { name: 'Filter by BNB', exact: true }).click();
    const tagFilter = page.getByRole('button', { name: '#BnB', exact: true });
    await expect(tagFilter).toHaveAttribute('aria-pressed', 'true');
    expect(await tagFilter.evaluate(element => getComputedStyle(element).color)).toBe(originalColor);
    await expect(page.getByRole('button', { name: '#BNB', exact: true })).toHaveCount(0);
    await expect(page.getByText('2 of 2 combos', { exact: true })).toBeVisible();
    await tagFilter.press('Space');
    await expect(tagFilter).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('article')).toHaveCount(2);
  });

  test('keeps tag colors distinct and readable across cards, filters, and editing in both themes', async ({ page }) => {
    await navigateToComboView(page);
    const tags = Array.from({ length: 8 }, (_, index) => `tag-${index}`);
    await addCombo(page, 'Colored tags', '5L > 236H', tags);
    const card = page.getByRole('article', { name: 'Colored tags', exact: true });
    await page.getByTitle('Filter Combos').click();
    for (const colorTheme of ['light', 'dark'] as const) {
      await page.evaluate(async colorTheme => {
        const path = '/src/lib/storage/indexedDbStorage.ts';
        const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
        await indexedDbStorage.settings.update({ colorTheme });
      }, colorTheme);
      await expect(page.locator('html')).toHaveClass(colorTheme === 'dark' ? /dark/ : /^$/);
      const colors: string[] = [];
      for (const tag of tags) {
        const chip = card.getByRole('button', { name: `Filter by ${tag}`, exact: true });
        const filter = page.getByRole('button', { name: `#${tag}`, exact: true });
        await chip.hover();
        await expect.poll(() => textContrast(chip), { message: `${colorTheme} card tag ${tag}` }).toBeGreaterThanOrEqual(4.5);
        const color = await chip.evaluate(element => getComputedStyle(element).color);
        colors.push(color);
        expect(await filter.evaluate(element => getComputedStyle(element).color)).toBe(color);
        await expect.poll(() => textContrast(filter), { message: `${colorTheme} inactive filter ${tag}` }).toBeGreaterThanOrEqual(4.5);
        await filter.click();
        await expect(filter).toHaveAttribute('aria-pressed', 'true');
        await expect.poll(() => textContrast(filter), { message: `${colorTheme} selected filter ${tag}` }).toBeGreaterThanOrEqual(4.5);
        await filter.press('Space');
        await expect(filter).toHaveAttribute('aria-pressed', 'false');
        await filter.press('Space');
        await expect(filter).toHaveAttribute('aria-pressed', 'true');
        const focus = await filter.evaluate(element => ({ style: getComputedStyle(element).outlineStyle, width: Number.parseFloat(getComputedStyle(element).outlineWidth) }));
        expect(focus.style).not.toBe('none');
        expect(focus.width).toBeGreaterThan(0);
        await filter.press('Space');
      }
      expect(new Set(colors).size).toBe(tags.length);
      await card.getByRole('button', { name: 'Edit combo', exact: true }).click();
      const editor = page.getByRole('dialog', { name: 'Edit Combo for E2E Hero', exact: true });
      for (const [index, tag] of tags.entries()) {
        const chip = editor.getByRole('button', { name: `Remove tag: ${tag}`, exact: true });
        expect(await chip.evaluate(element => getComputedStyle(element).color)).toBe(colors[index]);
        await expect.poll(() => textContrast(chip), { message: `${colorTheme} editor tag ${tag}` }).toBeGreaterThanOrEqual(4.5);
      }
      await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
  });

  test('persists favorite games and keeps them first', async ({
    page,
  }) => {
    await page.goto('/');
    await addGame(page, 'Alpha Fighter');
    await addGame(page, 'Zulu Fighter');

    const gameNames = page.locator('h3');
    await expect(gameNames).toHaveText(['Alpha Fighter', 'Zulu Fighter']);

    await page.locator('h3', { hasText: 'Zulu Fighter' }).first().hover();
    const inactive = page.getByRole('button', { name: 'Add to favorites: Zulu Fighter' });
    await expect(inactive.locator('.favorite-star-shine')).toHaveCount(0);
    await inactive.click();
    await expect(gameNames).toHaveText(['Zulu Fighter', 'Alpha Fighter']);
    await expect.poll(() => page.evaluate(async () => {
      const path = '/src/lib/storage/indexedDbStorage.ts';
      const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
      return (await indexedDbStorage.games.getAll()).find(game => game.name === 'Zulu Fighter')?.favorite;
    })).toBe(true);

    await page.reload();
    const favorite = page.getByRole('button', { name: 'Remove from favorites: Zulu Fighter' });
    await expect(favorite).toBeVisible();
    await expect(gameNames).toHaveText(['Zulu Fighter', 'Alpha Fighter']);
    const shine = favorite.locator('.favorite-star-shine');
    await expect(shine).toHaveCSS('animation-name', 'favorite-star-shine');
    await expect(shine).toHaveCSS('animation-duration', '6s');
    await expect(shine).toHaveCSS('animation-iteration-count', 'infinite');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(shine).toHaveCSS('animation-name', 'none');
  });

  test('marks selected combos as outdated', async ({ page }) => {
    await navigateToComboView(page);
    await addCombo(page, 'Patch Check Combo', '5L > 5H > 214H');

    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('menuitem', { name: 'Select Combos' }).click();
    await page.getByRole('button', { name: /^select all$/i }).click();
    await page.getByRole('button', { name: 'Mark Outdated' }).click();

    const comboMetadata = page
      .locator('h3', { hasText: 'Patch Check Combo' })
      .locator('..');
    await expect(comboMetadata.getByText('Outdated', { exact: true })).toBeVisible();
  });

  test('deletes selected combos through confirmation dialog', async ({
    page,
  }) => {
    await navigateToComboView(page);
    await addCombo(page, 'To Delete', '5L > 236L');

    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('menuitem', { name: 'Select Combos' }).click();
    await page.getByRole('button', { name: /^select all$/i }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();

    await expect(page.getByText('Delete 1 combo?')).toBeVisible();
    await page
      .getByRole('button', { name: /^delete \(1\)$/i })
      .last()
      .click();

    await expect(page.getByText(/no combos yet/i)).toBeVisible();
  });

  for (const profileCase of [
    {
      profile: 'NRS' as const,
      game: 'E2E Injustice Game',
      combo: 'Injustice Route',
      notation: 'B3 > JI2 > 123 xx BF2 MB',
      expectedIcons: [
        'Button 3, Attack 3',
        'JI, Jump-in attack',
        'Button 1, Attack 1',
        'Back',
        'Forward',
        'MB, Meter Burn',
      ],
    },
    {
      profile: 'Tekken' as const,
      game: 'E2E Tekken Game',
      combo: 'Tekken Route',
      notation: 'f,N,D/F+2',
      expectedIcons: [
        'Tap Forward',
        'Neutral',
        'Hold Down Forward',
        'Button 2, Right Punch',
      ],
    },
  ]) {
    test(`saves and reloads ${profileCase.profile} notation and icons`, async ({
      page,
    }) => {
      await page.goto('/');
      await addGame(page, profileCase.game, profileCase.profile);
      await page.locator('h3', { hasText: profileCase.game }).first().click();
      await addCharacter(page, 'E2E Fighter');
      await page.locator('h3', { hasText: 'E2E Fighter' }).first().click();
      await addCombo(page, profileCase.combo, profileCase.notation);
      await page.getByRole('button', { name: 'More options', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Icon notation', exact: true }).click();

      for (const label of profileCase.expectedIcons) {
        await expect(page.getByRole('img', { name: label }).first()).toBeVisible();
      }

      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      const settings = page.getByRole('region', { name: 'Settings', exact: true });
      await settings.getByRole('tab', { name: 'Notation', exact: true }).click();
      await settings.getByRole('radio', { name: 'Connected', exact: true }).click();
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await expect(page.locator('.combo-connected').getByRole('img', { name: 'Move boundary' }).first()).toBeVisible();

      // Icons render optimistically; reload only after the preferences are saved.
      await expect.poll(() => page.evaluate(async () => {
        const path = '/src/lib/storage/indexedDbStorage.ts';
        const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
        const saved = await indexedDbStorage.settings.get();
        return [saved.displayMode, saved.iconSeparatorStyle];
      })).toEqual(['visual-icons', 'connected']);
      await page.reload();
      await page.locator('h3', { hasText: profileCase.game }).first().click();
      await page.locator('h3', { hasText: 'E2E Fighter' }).first().click();
      await expect(
        page.locator('h3', { hasText: profileCase.combo }).first(),
      ).toBeVisible();
      await expect(page.locator('.combo-connected').getByRole('img', { name: 'Move boundary' }).first()).toBeVisible();
      if (profileCase.profile === 'NRS') {
        const cancelTile = page.locator('.combo-connected-tile').filter({ hasText: 'xx' });
        await expect(cancelTile.getByRole('img', { name: 'Button 1, Attack 1', exact: true })).toBeVisible();
        await expect(cancelTile.getByRole('img', { name: 'MB, Meter Burn', exact: true })).toBeVisible();
      }
      if (profileCase.profile === 'Tekken') {
        const attack = page.getByRole('img', { name: 'Button 2, Right Punch' }).first();
        await expect(attack).toHaveAttribute('width', '36');
        await page.evaluate(async () => {
          const path = '/src/lib/storage/indexedDbStorage.ts';
          const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
          await indexedDbStorage.settings.update({ accentColor: '#35d07f', iconStyle: 'round' });
        });
        const glyph = attack.locator('image');
        await expect(glyph).toHaveAttribute('href', /%2335d07f/);
        await expect(attack.locator('circle, rect, path')).toHaveCount(0);
        await page.getByRole('button', { name: 'Edit combo', exact: true }).click();
        const editor = page.getByRole('dialog', { name: /edit combo for/i });
        const buttons = editor.getByText('Available buttons:', { exact: true }).locator('..');
        const reference = buttons.getByRole('img', { name: 'Button 2, Right Punch', exact: true });
        await expect(reference).toHaveAttribute('width', '29');
        await expect(reference.locator('image')).toHaveAttribute('href', /%2335d07f/);
        await expect(reference.locator('circle, rect, path')).toHaveCount(0);
        await expect(buttons.getByText('2', { exact: true })).toBeVisible();
        await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
        const colors = await glyph.evaluate(async element => {
          const source = element.getAttribute('href');
          if (!source) throw new Error('Missing Tekken glyph');
          const image = new Image();
          image.src = source;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 72;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Missing 2D context');
          context.drawImage(image, 0, 0, 72, 72);
          return {
            active: Array.from(context.getImageData(51, 16, 1, 1).data),
            inactive: Array.from(context.getImageData(22, 25, 1, 1).data),
          };
        });
        expect(colors.active[1]).toBeGreaterThan(colors.active[0]);
        expect(colors.active[1]).toBeGreaterThan(colors.active[2]);
        expect(colors.inactive).toEqual([232, 232, 232, 255]);
      }
      for (const label of profileCase.expectedIcons) {
        await expect(page.getByRole('img', { name: label }).first()).toBeVisible();
      }
    });
  }
});
