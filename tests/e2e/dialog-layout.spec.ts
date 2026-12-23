import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('keeps video controls visible with a long combo title', async ({ page }) => {
  const name = 'Corner route with a long title that needs to wrap beside the video display controls';
  await page.setViewportSize({ width: 2200, height: 1320 });
  await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Demo video</p>' }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  await page.evaluate(async name => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    const gameId = await indexedDbStorage.games.add({ name: 'Video game', buttonLayout: ['A'] });
    const characterId = await indexedDbStorage.characters.add({ gameId, name: 'Video fighter' });
    await indexedDbStorage.combos.add({ characterId, name, notation: 'A', parsedNotation: [], tags: [], demoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  }, name);
  await page.getByRole('heading', { name: 'Video game', exact: true }).click();
  await page.getByRole('heading', { name: 'Video fighter', exact: true }).click();
  const opener = page.getByRole('button', { name: 'Watch Demo' });
  await opener.click();
  const player = page.getByRole('dialog', { name: `${name} — Demo`, exact: true });
  await expect(player.getByRole('heading')).toContainText('//');
  const video = player.locator('iframe');
  for (const [label, width] of [['SM', 526], ['MD', 854], ['LG', 1280], ['XL', 1920]] as const) {
    const size = player.getByRole('button', { name: label, exact: true });
    await size.click();
    await expect(size).toHaveAttribute('aria-pressed', 'true');
    await expect(video).toHaveCSS('width', `${width}px`);
    expect((await video.boundingBox())?.height).toBeCloseTo(width * 9 / 16, 0);
  }
  await page.setViewportSize({ width: 1280, height: 540 });
  await expect(video).toBeInViewport({ ratio: 1 });
  const shortVideo = await video.boundingBox();
  expect(shortVideo?.height).toBeGreaterThan(200);
  expect(shortVideo?.height).toBeLessThanOrEqual(380);
  expect(shortVideo?.width).toBeCloseTo((shortVideo?.height ?? 0) * 16 / 9, 0);
  await page.setViewportSize({ width: 320, height: 480 });
  await expect(player.getByRole('button', { name: 'Fullscreen', exact: true })).toBeInViewport();
  const playerClose = player.getByRole('button', { name: 'Close', exact: true });
  await expect(playerClose).toHaveCount(1);
  await expect(playerClose).toBeInViewport();
  await expect(video).toHaveCSS('height', '200px');
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

test('opens Export at its heading and shows focus when tabbing to controls', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: 'Export data', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Export Data', exact: true });
  const title = dialog.getByRole('heading', { name: 'Export Data', exact: true });
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  const first = dialog.getByRole('button', { name: 'Select all', exact: true });

  await opener.click();
  await expect(title).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
  const restingShadow = await cancel.evaluate(element => getComputedStyle(element).boxShadow);
  await expect(cancel).not.toBeFocused();
  await expect(first).toBeEnabled();
  await page.keyboard.press('Shift+Tab');
  await expect(cancel).toBeFocused();
  await expect(cancel).not.toHaveCSS('box-shadow', restingShadow);
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(title).toBeFocused();
  await expect(first).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await expect(first).not.toHaveCSS('box-shadow', 'none');
});

test('caps Export height and keeps video and export controls visible as the library scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto('/');
  const opener = page.getByRole('button', { name: 'Open menu', exact: true });
  await expect(opener).toBeVisible();
  await page.evaluate(async () => {
    const path = '/src/lib/storage/indexedDbStorage.ts';
    const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
    for (let index = 1; index <= 16; index++) {
      await indexedDbStorage.games.add({ name: `Export fixture ${index}`, buttonLayout: ['A'] });
    }
  });
  await opener.click();
  await page.getByRole('menuitem', { name: 'Export Data', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export Data', exact: true });
  await expect(dialog.getByRole('heading', { name: 'Export Data', exact: true })).toBeFocused();
  await expect(dialog.getByText('Choose which games, characters, or individual combos to include in the backup.', { exact: true })).toBeInViewport();
  const summary = dialog.getByRole('status', { name: 'Export summary' });
  const videos = dialog.getByRole('switch', { name: 'Include demo videos' });
  await expect(summary).toHaveText('16 games · 0 characters · 0 combos');
  const compactHeight = (await dialog.boundingBox())?.height ?? Infinity;
  expect(compactHeight).toBeLessThanOrEqual(464);
  await dialog.locator('[data-slot="dialog-body"]').evaluate((body) => { body.scrollTop = body.scrollHeight; });
  await expect.poll(() => dialog.locator('[data-slot="dialog-body"]').evaluate((body) => body.scrollTop)).toBeGreaterThan(0);
  await expect(videos).toBeInViewport();
  await expect(videos).toBeDisabled();
  await expect(summary).toBeInViewport();
  await expect(summary).toHaveCSS('text-align', 'center');
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  const [dialogBox, summaryBox, cancelBox] = await Promise.all([
    dialog.boundingBox(), summary.boundingBox(), cancel.boundingBox(),
  ]);
  if (!dialogBox || !summaryBox || !cancelBox) throw new Error('Export footer is not visible');
  expect(summaryBox.x + summaryBox.width / 2).toBeCloseTo((dialogBox.x + 1 + cancelBox.x) / 2);
  await expect(dialog.getByRole('button', { name: 'Export', exact: true })).toBeInViewport();
  await page.setViewportSize({ width: 320, height: 900 });
  await expect.poll(async () => (await dialog.boundingBox())?.height).toBe(576);
  await expect(videos).toBeInViewport();
  await cancel.click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('preserves artwork proportions and unsaved fields through nested cover search', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route('**/api/igdb', route => route.fulfill({ json: [] }));
  await page.goto('/');
  const opener = page.getByRole('button', { name: /add your first game/i });
  await opener.click();
  const editor = page.getByRole('dialog', { name: 'Add New Game', exact: true });
  await expect(editor.getByRole('heading', { name: 'Add New Game', exact: true }).getByText('//')).toBeVisible();
  await expect(editor.getByText('Button Colors', { exact: true }).locator('..')).toHaveCSS('border-top-width', '0px');
  await editor.getByLabel('Game Name').fill('Artwork test');
  const left = await editor.locator('.entity-artwork').boundingBox();
  const right = await editor.locator('.entity-identity').boundingBox();
  expect(left?.width).toBeLessThan((right?.width ?? 0) * 0.7);
  await page.locator('input[type=file][accept="image/*"]').setInputFiles(resolve('src/assets/images/defaultGame.jpg'));
  const image = editor.locator('[data-slot="cover-image"]');
  await expect(image).toBeVisible();
  const frame = await image.locator('..').boundingBox();
  expect((frame?.width ?? 0) / (frame?.height ?? 1)).toBeCloseTo(3 / 4, 2);
  // Wait for intrinsic image dimensions to replace the temporary "cover"
  // fallback. Chromium may omit the trailing auto axis when serializing CSS.
  await expect.poll(() => image.evaluate(element => getComputedStyle(element).backgroundSize))
    .toMatch(/^\d+(\.\d+)?%( auto)?$/);
  const [width, height = 'auto'] = await image.evaluate(element => getComputedStyle(element).backgroundSize.split(' '));
  expect(width).toMatch(/^\d+(\.\d+)?%$/);
  expect(height).toBe('auto');
  const search = editor.getByRole('button', { name: /search online/i });
  await search.click();
  const picker = page.getByRole('dialog', { name: /search game covers/i });
  const pickerTitle = picker.getByRole('heading', { name: 'Search Game Covers' });
  await expect(pickerTitle.getByText('//')).toBeVisible();
  await expect(pickerTitle).toBeFocused();
  await expect(picker.getByText('Choose an image to preview it in the editor before saving.', { exact: true })).toBeVisible();
  await expect(picker.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  await expect(picker.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
  await page.keyboard.press('Shift+Tab');
  await expect(picker.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(search).toBeFocused();
  await expect(editor.getByLabel('Game Name')).toHaveValue('Artwork test');
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(opener).toBeFocused();
});

test('keeps the mobile editor and interactive notation guide usable', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/');
  await page.getByRole('button', { name: /add your first game/i }).click();
  const editor = page.getByRole('dialog');
  const box = await editor.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);
  await expect(editor.getByRole('button', { name: 'Add Game', exact: true })).toBeVisible();
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'Notation Guide' }).click();
  const guide = page.getByRole('dialog', { name: 'Combo Notation Guide' });
  await expect(guide.getByText('Look up an input or try a sequence in the live preview.', { exact: true })).toBeInViewport();
  await expect(guide.getByRole('button', { name: 'Close', exact: true })).toHaveCount(1);
  await expect(guide.getByRole('textbox', { name: 'Notation', exact: true })).toBeVisible();
  const example = guide.getByRole('button', { name: /^Try / }).first();
  const notation = (await example.getAttribute('aria-label'))?.slice(4);
  await example.click();
  await expect(guide.getByRole('textbox', { name: 'Notation', exact: true })).toHaveValue(notation ?? '');
  await guide.getByRole('textbox', { name: 'Notation', exact: true }).scrollIntoViewIfNeeded();
  await expect(guide.getByRole('textbox', { name: 'Notation', exact: true })).toBeVisible();
});
