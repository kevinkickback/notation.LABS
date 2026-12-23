import { expect, test } from '@playwright/test';
import packageJson from '../../package.json' with { type: 'json' };

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`keeps status controls steady through navigation with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: reducedMotion === 'reduce' ? 320 : 1440, height: 780 });
    await page.addInitScript(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        if (this.hasAttribute('data-status-transition')) {
          const root = document.documentElement;
          root.dataset.statusMotionCount = String(Number(root.dataset.statusMotionCount ?? 0) + 1);
          root.dataset.statusMotionStart = String((keyframes as Keyframe[])[0].translate);
        }
        return animate.call(this, keyframes, options);
      };
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
    await page.evaluate(async () => {
      const path = '/src/lib/storage/indexedDbStorage.ts';
      const { indexedDbStorage } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/storage/indexedDbStorage');
      const gameId = await indexedDbStorage.games.add({ name: 'Motion game', buttonLayout: ['A'] });
      await indexedDbStorage.characters.add({ gameId, name: 'Motion character' });
    });

    const footer = page.getByRole('contentinfo');
    const notifications = footer.getByRole('button', { name: 'Notifications' });
    const version = footer.getByText(`v${packageJson.version}`, { exact: true });
    const root = page.locator('html');
    await expect(notifications).toBeVisible();
    await notifications.evaluate(element => element.setAttribute('data-original-trigger', 'true'));
    const bounds = await footer.boundingBox();
    const notificationBounds = await notifications.boundingBox();
    await expect(root).not.toHaveAttribute('data-status-motion-count');

    const back = page.getByRole('button', { name: 'Back', exact: true });
    const pages = [
      { from: page.getByRole('heading', { name: 'Motion game', exact: true }), heading: 'Characters', start: '-80% 0' },
      { from: page.getByRole('heading', { name: 'Motion character', exact: true }), heading: 'Motion character', start: '-80% 0' },
      { from: back, heading: 'Characters', start: '180% 0' },
      { from: back, heading: 'Game Library', start: '180% 0' },
    ];
    for (const [index, step] of pages.entries()) {
      await step.from.click();
      await expect(page.getByRole('heading', { name: step.heading, exact: true, level: 2 })).toBeVisible();
      if (reducedMotion === 'no-preference') {
        await expect(root).toHaveAttribute('data-status-motion-count', String(index + 1));
        await expect(root).toHaveAttribute('data-status-motion-start', step.start);
      } else {
        await expect(root).not.toHaveAttribute('data-status-motion-count');
      }
      await expect(version).toBeVisible();
      await expect(notifications).toHaveAttribute('data-original-trigger', 'true');
      expect(await footer.boundingBox()).toEqual(bounds);
      expect(await notifications.boundingBox()).toEqual(notificationBounds);
    }
  });
}

for (const width of [320, 800, 1440]) {
  test(`scrolls a long library above the full-width status bar at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
    await page.evaluate(async () => {
      const path = '/src/lib/application/gameCommands.ts';
      const { createGame } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/application/gameCommands');
      for (let index = 0; index < 40; index++) await createGame({ name: `Game ${String(index).padStart(2, '0')}`, buttonLayout: ['A'], notationProfile: 'standard' });
    });
    const area = page.locator('.workspace-scroll-area');
    const controls = page.getByRole('region', { name: 'Game library controls' });
    const footer = page.getByRole('contentinfo');
    await expect.poll(() => area.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(500);
    const initial = await footer.boundingBox();
    const heading = page.getByRole('heading', { name: 'Game Library', exact: true });
    await expect(heading.getByText('//', { exact: true })).toBeVisible();
    await expect(heading).toHaveCSS('white-space', 'nowrap');
    const [title, toolbar] = await Promise.all([heading.boundingBox(), controls.boundingBox()]);
    if (!title || !toolbar) throw new Error('Library header geometry is unavailable');
    if (width >= 1024) {
      expect(toolbar.x).toBeGreaterThan(title.x + title.width);
      expect(toolbar.y).toBeLessThan(title.y + title.height);
    } else {
      expect(toolbar.y).toBeGreaterThan(title.y + title.height);
    }
    const lastGame = page.getByRole('heading', { name: 'Game 39', exact: true });
    await area.evaluate(element => { element.scrollTop = element.scrollHeight; });
    const bounds = await area.boundingBox();
    const final = await footer.boundingBox();
    if (!bounds || !final || !initial) throw new Error('Workspace geometry is unavailable');
    await expect(lastGame).toBeInViewport();
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(final.y);
    expect(final).toEqual(initial);
    expect(final.x).toBe(0);
    expect(final.width).toBe(width);
    expect(final.y + final.height).toBe(600);
    expect(await area.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    const viewport = await page.evaluate(() => ({ y: scrollY, height: document.documentElement.scrollHeight, width: document.documentElement.scrollWidth }));
    expect(viewport).toEqual({ y: 0, height: 600, width });

    const search = controls.getByRole('searchbox', { name: 'Search games', exact: true });
    await search.scrollIntoViewIfNeeded();
    await search.fill('Game 39');
    await expect(page.getByText('1 of 40 games', { exact: true })).toBeVisible();
    await expect(lastGame).toBeVisible();
    await controls.getByRole('button', { name: 'More library actions', exact: true }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await lastGame.scrollIntoViewIfNeeded();
    await expect(lastGame).toBeInViewport();
    await lastGame.click();
    await expect(page.getByRole('button', { name: 'Add Character', exact: true })).toBeVisible();
    await expect(controls).toHaveCount(0);
  });
}

test('keeps version and connection status in a viewport-safe footer', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No Games Yet' })).toBeVisible();
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByText(`v${packageJson.version}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('banner').getByText(`v${packageJson.version}`, { exact: true })).toHaveCount(0);
  await expect(footer.getByText('Up to date')).toHaveCount(0);
  await expect(footer.getByText(/Image search|Current version/)).toHaveCount(0);
  await context.setOffline(true);
  await expect(footer.getByText('Offline · updates unavailable')).toBeVisible();
  await page.setViewportSize({ width: 375, height: 700 });
  const box = await footer.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(700);
  await context.setOffline(false);
  await expect(footer.getByText('Offline · updates unavailable')).toHaveCount(0);
  await expect(footer.getByText(`v${packageJson.version}`, { exact: true })).toBeVisible();
});
