import { expect, test } from '@playwright/test';

test('shares toolbar and collection motion while keeping combo reordering and actions usable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async () => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      const motion = this.getAttribute('data-library-motion');
      const kind = motion === 'delete' ? 'comboDelete' : motion === 'search-exit' ? 'comboExit'
        : this.hasAttribute('data-combo-entry') && Array.isArray(keyframes) && keyframes[0]?.opacity === 0 ? 'comboReturn' : undefined;
      if (kind) {
        const data = document.documentElement.dataset;
        data[kind] = String(Number(data[kind] ?? 0) + 1);
      }
      return animate.call(this, keyframes, options);
    };
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    await indexedDbStorage.settings.update({ confirmBeforeDelete: true });
    const gameId = await indexedDbStorage.games.add({ name: 'Combo workspace game', buttonLayout: ['A'] });
    const characterId = await indexedDbStorage.characters.add({ gameId, name: 'Combo workspace character' });
    await indexedDbStorage.combos.add({ characterId, name: 'Alpha route', notation: 'A', parsedNotation: [], tags: [] });
    await indexedDbStorage.combos.add({ characterId, name: 'Beta route', notation: 'A', parsedNotation: [], tags: [] });
  });
  await page.getByRole('heading', { name: 'Combo workspace game', exact: true }).click();
  await page.getByRole('heading', { name: 'Combo workspace character', exact: true }).click();

  const controls = page.getByRole('region', { name: 'Combo controls' });
  const root = page.locator('html');
  const search = controls.getByRole('searchbox', { name: 'Search combos' });
  const alpha = page.getByRole('article', { name: 'Alpha route' });
  const beta = page.getByRole('article', { name: 'Beta route' });
  await expect(page.getByRole('heading', { name: 'Combos', exact: true }).getByText('//')).toBeVisible();
  await expect(controls).toHaveCSS('backdrop-filter', /blur/);
  await expect(search).toHaveAttribute('placeholder', 'Search 2 combos...');
  const notebookToggle = controls.getByRole('button', { name: 'Notes & Resources' });
  await notebookToggle.click();
  const notebook = page.getByRole('dialog', { name: 'Combo workspace character Notebook' });
  await expect(notebook).toBeVisible();
  await notebookToggle.click();
  await expect(notebook).toBeHidden();
  const addCombo = controls.getByRole('button', { name: 'Add Combo', exact: true });
  await addCombo.click();
  const editor = page.getByRole('dialog', { name: /Add Combo for/ });
  await expect(editor.getByRole('heading')).toBeFocused();
  await expect(editor.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(editor.getByRole('textbox', { name: 'Combo Name' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(addCombo).toBeFocused();
  await controls.getByRole('button', { name: 'Open command palette' }).click();
  const commandSearch = page.getByRole('combobox', { name: 'Search commands' });
  await expect(commandSearch).toBeFocused();
  await commandSearch.fill('icon notation');
  await commandSearch.press('Enter');
  await expect(commandSearch).toBeHidden();
  await controls.getByRole('button', { name: 'More options' }).click();
  await expect(page.getByRole('menuitem', { name: 'Icon notation' })).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('Escape');

  await beta.hover();
  await expect(beta).toHaveCSS('translate', 'none');
  await expect(beta).toHaveCSS('box-shadow', 'none');
  await search.fill('Alpha');
  await expect(beta).toHaveCount(0);
  await expect(root).toHaveAttribute('data-combo-exit', '1');
  await expect(alpha.getByRole('button', { name: 'Reorder Alpha route' })).toBeDisabled();
  await search.clear();
  await expect(beta).toBeVisible();
  await expect(root).toHaveAttribute('data-combo-return', '1');
  await search.hover();
  await expect(beta).toHaveCSS('translate', 'none');

  const firstHandle = page.getByRole('button', { name: /^Reorder / }).first();
  const firstName = await firstHandle.getAttribute('aria-label');
  await firstHandle.press('Space');
  await expect(firstHandle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowDown');
  const secondId = await page.getByRole('article').last().getAttribute('data-combo-entry');
  await expect(page.locator('[role="status"][aria-live="assertive"]'))
    .toContainText(`was moved over droppable area ${secondId}`);
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: /^Reorder / }).last()).toHaveAttribute('aria-label', firstName!);

  await beta.getByRole('button', { name: 'Delete combo' }).click();
  const confirmation = page.getByRole('alertdialog', { name: 'Delete combo?' });
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(root).not.toHaveAttribute('data-combo-delete');
  await expect(beta).toBeVisible();
  await beta.getByRole('button', { name: 'Delete combo' }).click();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(confirmation).toBeHidden();
  await expect(alpha).toBeVisible();
  await expect(beta).toHaveCount(0);
  await expect(root).toHaveAttribute('data-combo-delete', '1');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 700 });
  await alpha.hover();
  await expect(alpha).toHaveCSS('translate', 'none');
  await search.fill('no match');
  await expect(alpha).toHaveCount(0);
  await expect(root).toHaveAttribute('data-combo-exit', '1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
