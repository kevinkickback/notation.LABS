import { expect, test } from '@playwright/test';

test('opens Settings in the workbench and exposes each category on desktop and mobile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 500 }]) {
    await page.setViewportSize(viewport);
    const compact = viewport.width < 640;
    const opener = page.getByRole('button', { name: compact ? 'Open menu' : 'Settings', exact: true });
    await opener.press('Enter');
    if (compact) await page.getByRole('menuitem', { name: 'Settings', exact: true }).press('Enter');

    const settings = page.getByRole('region', { name: 'Settings', exact: true });
    const title = settings.getByRole('heading', { name: 'Settings', exact: true });
    const tabs = settings.getByRole('tablist');
    await expect(title).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'No Games Yet' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(tabs).toHaveAttribute('aria-orientation', compact ? 'horizontal' : 'vertical');
    await expect(settings.locator('.settings-layout')).toHaveCSS('grid-template-columns', compact ? /^\d+px$/ : /^176px \d+px$/);
    const general = tabs.getByRole('tab', { name: 'General' });
    await general.press(compact ? 'ArrowRight' : 'ArrowDown');
    await expect(tabs.getByRole('tab', { name: 'Colors' })).toBeFocused();
    await expect(settings.getByRole('tabpanel', { name: 'Colors' })).toContainText('Separators');
    await tabs.getByRole('tab', { name: 'Notation' }).click();
    await expect(settings.getByRole('tabpanel', { name: 'Notation' })).toContainText('Display Mode');
    await tabs.getByRole('tab', { name: 'About' }).click();
    await expect(settings.getByRole('button', { name: /changelog/i })).toHaveCount(0);
    await tabs.getByRole('tab', { name: 'General' }).click();
    const changelog = settings.getByRole('button', { name: /^Changelog \(v/ });
    await changelog.click();
    const history = page.getByRole('dialog', { name: /^Changelog — v/ });
    await expect(history.getByRole('heading', { name: /^Changelog — v/ })).toBeFocused();
    await expect(history.getByRole('heading', { name: /^Changelog — v/ })).toContainText('//');
    const closeHistory = history.getByRole('button', { name: 'Close', exact: true });
    await expect(closeHistory).toHaveCount(1);
    await expect(closeHistory).toBeInViewport();
    await expect(history.locator('[data-slot="dialog-footer"]').getByRole('button', { name: 'Close', exact: true })).toBeVisible();
    await expect(history.locator('[data-slot="dialog-close"]')).toHaveCount(0);
    const version = history.getByRole('combobox', { name: 'Release version' });
    await expect(version).toContainText('(Current)');
    const historyTitleBox = await history.getByRole('heading', { name: /^Changelog — v/ }).boundingBox();
    const versionBox = await version.boundingBox();
    if (!historyTitleBox || !versionBox) throw new Error('Changelog header is missing');
    expect(versionBox.y).toBeCloseTo(historyTitleBox.y, 0);
    expect(versionBox.x).toBeGreaterThan(historyTitleBox.x + historyTitleBox.width);
    await version.click();
    await page.getByRole('option', { name: 'v1.8.0', exact: true }).click();
    await expect(history.getByText(/Added the ability to favorite games and characters/)).toBeVisible();
    if (compact) await page.keyboard.press('Escape');
    else await closeHistory.click();
    await expect(changelog).toBeFocused();
    expect(await page.locator('.workspace-scroll-area').evaluate((element) => element.scrollWidth)).toBe(viewport.width);

    const back = page.getByRole('button', { name: 'Back', exact: true });
    await page.mouse.move(0, 0);
    await expect(back).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(back).toHaveCSS('border-top-width', '0px');
    await back.click();
    await expect(settings).toBeHidden();
    await expect(opener).toBeFocused();
  }
});

test('returns from Settings to the same combo search and scroll position', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const gameId = await indexedDbStorage.games.add({ name: 'Settings test game', buttonLayout: ['A'] });
    const characterId = await indexedDbStorage.characters.add({ gameId, name: 'Settings test fighter' });
    for (let index = 0; index < 18; index++) {
      await indexedDbStorage.combos.add({ characterId, name: `Practice combo ${index}`, notation: 'A', parsedNotation: [], tags: [] });
    }
  });
  await page.getByRole('heading', { name: 'Settings test game' }).click();
  await page.getByRole('heading', { name: 'Settings test fighter' }).click();
  const search = page.getByRole('searchbox', { name: 'Search combos' });
  await search.fill('Practice');
  await expect(page.getByRole('article', { name: 'Practice combo 17' })).toBeVisible();
  const scroller = page.locator('.workspace-scroll-area');
  await scroller.evaluate((element) => { element.scrollTop = 400; });
  const workspaceTop = await scroller.evaluate((element) => element.scrollTop);
  expect(workspaceTop).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeFocused();
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBe(0);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox', { name: 'Search commands' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(search).toHaveValue('Practice');
  await expect(page.getByRole('heading', { name: 'Combos', exact: true })).toBeVisible();
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBe(workspaceTop);
});
