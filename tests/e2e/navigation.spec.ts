import { expect, test } from '@playwright/test';

test('switches layouts from overflow and scopes Ctrl+K to the displayed library', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const gameId = await indexedDbStorage.games.add({ name: 'Palette fixture', buttonLayout: ['A'] });
    await indexedDbStorage.characters.add({ gameId, name: 'Palette character' });
  });
  const controls = page.getByRole('region', { name: 'Game library controls' });
  const search = controls.getByRole('searchbox', { name: 'Search games' });
  const shortcut = controls.getByRole('button', { name: 'Open command palette' });
  const overflow = controls.getByRole('button', { name: 'More library actions' });
  const palette = page.getByRole('dialog', { name: 'Game Library commands' });
  const commands = palette.getByRole('combobox', { name: 'Search commands' });
  const entries = page.locator('[data-library-entries]');
  await expect(controls.getByRole('button', { name: 'Sort' })).toBeVisible();
  await expect(controls.getByRole('button', { name: 'Add Game' })).toBeVisible();

  await search.fill('Palette');
  await page.keyboard.press('Control+k');
  await expect(commands).toBeFocused();
  await expect(palette.getByRole('option', { name: 'Grid view Current' })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(entries).toHaveCSS('display', 'flex');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('Palette');

  await expect(shortcut).toHaveText('Ctrl+K');
  const searchBounds = await search.boundingBox();
  const shortcutBounds = await shortcut.boundingBox();
  expect(shortcutBounds!.x).toBeGreaterThan(searchBounds!.x);
  expect(shortcutBounds!.x + shortcutBounds!.width).toBeLessThan(searchBounds!.x + searchBounds!.width);
  await shortcut.click();
  await expect(commands).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(shortcut).toBeFocused();
  await expect(search).toHaveValue('Palette');
  await search.clear();
  await expect(search).toBeEmpty();

  await overflow.click();
  await expect(page.getByRole('menuitem', { name: 'List view' })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('menuitem', { name: 'Grid view' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(entries).toHaveCSS('display', 'grid');
  await overflow.click();
  await page.getByRole('menuitem', { name: /Command palette/ }).click();
  await expect(commands).toBeFocused();
  await commands.fill('list');
  await expect(palette.getByRole('option')).toHaveCount(1);
  await commands.press('Enter');
  await expect(entries).toHaveCSS('display', 'flex');
  await expect(overflow).toBeFocused();

  await controls.getByRole('button', { name: 'Add Game' }).click();
  await page.keyboard.press('Control+k');
  await expect(palette).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('heading', { name: 'Palette fixture', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Characters' })).toBeVisible();
  const roster = page.getByRole('region', { name: 'Character controls' });
  const rosterSearch = roster.getByRole('searchbox', { name: 'Search characters' });
  const rosterShortcut = roster.getByRole('button', { name: 'Open command palette' });
  const rosterPalette = page.getByRole('dialog', { name: 'Character commands' });
  const rosterCommands = rosterPalette.getByRole('combobox', { name: 'Search commands' });
  await rosterSearch.fill('Palette');
  await rosterShortcut.click();
  await expect(rosterCommands).toBeFocused();
  await rosterCommands.fill('list');
  await rosterCommands.press('Enter');
  await expect(entries).toHaveCSS('display', 'flex');
  await expect(rosterShortcut).toBeFocused();
  await expect(rosterSearch).toHaveValue('Palette');

  await roster.getByRole('button', { name: 'More options' }).click();
  await expect(page.getByRole('menuitem', { name: 'List view' })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('menuitem', { name: 'Grid view' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(entries).toHaveCSS('display', 'grid');

  await page.keyboard.press('Control+k');
  await expect(rosterCommands).toBeFocused();
  await expect(palette).toBeHidden();
  await rosterCommands.press('Escape');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(controls).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(commands).toBeFocused();
  await expect(rosterPalette).toBeHidden();
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`collapses the Home breadcrumb with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: reducedMotion === 'reduce' ? 320 : 1440, height: 780 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
    await page.evaluate(async () => {
      const root = document.documentElement;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        const key = this.hasAttribute('data-library-entries') ? 'entryMotion'
          : this.hasAttribute('data-library-heading-text') ? 'titleMotion'
          : this.hasAttribute('data-library-accent') ? 'accentMotion'
          : this.classList.contains('library-heading-accent') ? 'accentExitMotion' : undefined;
        if (key) root.dataset[key] = String(Number(root.dataset[key] ?? 0) + 1);
        if (key && typeof options === 'object') {
          root.dataset[`${key}Duration`] = String(options.duration);
        }
        return animate.call(this, keyframes, options);
      };
      document.querySelector('[data-slot="breadcrumb"]')?.addEventListener('transitionrun', event => {
        const { target, propertyName } = event as TransitionEvent;
        if (propertyName === 'opacity' && target instanceof HTMLElement && target.hasAttribute('data-visible')) {
          root.dataset.breadcrumbMotion = String(Number(root.dataset.breadcrumbMotion ?? 0) + 1);
        }
      });
      document.querySelector('[data-breadcrumb-bar]')?.addEventListener('transitionrun', event => {
        if ((event as TransitionEvent).propertyName === 'grid-template-rows' && event.target === event.currentTarget) {
          root.dataset.barMotion = String(Number(root.dataset.barMotion ?? 0) + 1);
        }
      });
      const path = '/src/lib/storage/indexedDbStorage.ts';
      const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
      const gameId = await indexedDbStorage.games.add({ name: 'Transition game', buttonLayout: ['A'] });
      await indexedDbStorage.characters.add({ gameId, name: 'Transition character' });
    });

    const breadcrumb = page.getByRole('navigation', { name: 'breadcrumb' });
    const bar = page.locator('[data-breadcrumb-bar]');
    const gamesCrumb = breadcrumb.getByText('Games', { exact: true });
    const root = page.locator('html');
    await expect(breadcrumb).toHaveCount(0);
    await expect(bar).toHaveCSS('height', '0px');
    await page.getByRole('heading', { name: 'Transition game', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Characters', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Transition character', exact: true })).toBeVisible();
    await expect(breadcrumb.getByText('Transition game', { exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(bar).toHaveCSS('height', '49px');
    const expanded = await bar.boundingBox();
    const initialGames = await gamesCrumb.boundingBox();
    if (reducedMotion === 'no-preference') {
      await expect(root).toHaveAttribute('data-breadcrumb-motion', '3');
      await expect(root).toHaveAttribute('data-bar-motion', '1');
      for (const kind of ['title', 'entry']) {
        await expect(root).toHaveAttribute(`data-${kind}-motion`, '1');
      }
    }

    await page.getByRole('heading', { name: 'Transition character', exact: true, level: 3 }).click();
    await expect(page.getByRole('heading', { name: 'Combos', exact: true, level: 2 })).toBeVisible();
    await expect(breadcrumb.getByText('Transition character', { exact: true })).toHaveAttribute('aria-current', 'page');
    expect(await bar.boundingBox()).toEqual(expanded);
    expect(await gamesCrumb.boundingBox()).toEqual(initialGames);
    if (reducedMotion === 'no-preference') {
      await expect(root).toHaveAttribute('data-breadcrumb-motion', '4');
      for (const kind of ['title', 'entry']) {
        await expect(root).toHaveAttribute(`data-${kind}-motion`, '2');
      }
    }

    await breadcrumb.getByRole('button', { name: 'Transition game', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Characters', exact: true })).toBeVisible();
    await expect(breadcrumb.getByText('Transition game', { exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveCount(1);
    if (reducedMotion === 'no-preference') {
      await expect(root).toHaveAttribute('data-breadcrumb-motion', '5');
      for (const kind of ['title', 'entry']) {
        await expect(root).toHaveAttribute(`data-${kind}-motion`, '3');
      }
    }

    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Game Library', exact: true })).toBeVisible();
    await expect(breadcrumb).toHaveCount(0);
    await expect(bar).toHaveCSS('height', '0px');
    if (reducedMotion === 'no-preference') {
      await expect(root).toHaveAttribute('data-breadcrumb-motion', '8');
      await expect(root).toHaveAttribute('data-bar-motion', '2');
    } else {
      await expect(root).not.toHaveAttribute('data-breadcrumb-motion');
      await expect(root).not.toHaveAttribute('data-bar-motion');
    }
    for (const kind of ['title', 'entry', 'accent', 'accent-exit']) {
      if (reducedMotion === 'no-preference') await expect(root).toHaveAttribute(`data-${kind}-motion`, '4');
      else await expect(root).not.toHaveAttribute(`data-${kind}-motion`);
    }
    if (reducedMotion === 'no-preference') {
      await expect(root).toHaveAttribute('data-title-motion-duration', '360');
      await expect(root).toHaveAttribute('data-entry-motion-duration', '420');
    }
  });
}

test('does not flash empty states when game and character reads are delayed', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Export data', exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const gameId = await indexedDbStorage.games.add({ name: 'Navigation fixture', buttonLayout: ['A'] });
    const characterId = await indexedDbStorage.characters.add({ gameId, name: 'Navigation character' });
    await indexedDbStorage.combos.add({ characterId, name: 'Navigation combo', notation: 'A', parsedNotation: [], tags: [] });
    const readCharacters = indexedDbStorage.characters.getByGame;
    const readCombos = indexedDbStorage.combos.getByCharacter;
    indexedDbStorage.characters.getByGame = id => readCharacters(id).then(async rows => { await new Promise(resolve => setTimeout(resolve, 750)); return rows; });
    indexedDbStorage.combos.getByCharacter = id => readCombos(id).then(async rows => { await new Promise(resolve => setTimeout(resolve, 750)); return rows; });
  });
  await expect(page.locator('h3', { hasText: 'Navigation fixture' })).toBeVisible();
  await page.evaluate(() => {
    const emptyFlashes: string[] = [];
    Object.assign(window, { emptyFlashes });
    const observer = new MutationObserver(() => {
      const text = document.querySelector('main')?.textContent ?? '';
      if (/No Games Yet|No characters added yet|No combos match/.test(text)) emptyFlashes.push(text);
    });
    observer.observe(document.querySelector('.app-workspace')!, { childList: true, subtree: true });
  });
  await page.locator('h3', { hasText: 'Navigation fixture' }).click();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('h3', { hasText: 'Navigation fixture' })).toBeVisible();
  const breadcrumb = page.getByRole('navigation', { name: 'breadcrumb' });
  await expect(breadcrumb).toHaveCount(0);
  await expect(page.locator('h3', { hasText: 'Navigation character' })).toBeVisible();
  await page.locator('h3', { hasText: 'Navigation character' }).click();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await expect(page.locator('h3', { hasText: 'Navigation character' })).toBeVisible();
  await expect(page.locator('h3', { hasText: 'Navigation combo' })).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  expect(await page.evaluate(() => (window as unknown as { emptyFlashes: string[] }).emptyFlashes)).toEqual([]);
});
