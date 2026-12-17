import { expect, test } from '@playwright/test';

test('previews both icon separator layouts and remembers the choice', async ({ page }) => {
  await page.goto('/');
  const notationSettings = async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
    await dialog.getByRole('tab', { name: 'Notation', exact: true }).click();
    return dialog;
  };

  let settings = await notationSettings();
  await expect(settings.getByRole('radio', { name: 'Inline', exact: true })).toBeChecked();
  const choices = settings.getByRole('radiogroup', { name: 'Icon Separators' });
  const inlineSample = choices.locator('label').filter({ hasText: 'Inline' });
  await expect(inlineSample.locator('svg[aria-label="Chain"]')).toBeVisible();
  await expect(choices.locator('label').filter({ hasText: 'Connected' }).locator('.combo-connected-tile')).toHaveCount(3);
  for (const label of ['Inline', 'Connected']) {
    const sample = choices.locator('label').filter({ hasText: label });
    await expect(sample.locator('svg[width="26"]')).toHaveCount(3);
  }
  const inlineChain = settings.getByRole('img', { name: 'Chain', exact: true });
  const inlineLanding = settings.getByRole('img', { name: 'Landing', exact: true });
  await expect(inlineChain).toHaveAttribute('height', '32');
  const metrics = await inlineChain.evaluate(chain => {
    const group = chain.parentElement;
    const nextInput = group?.nextElementSibling?.querySelector('svg');
    const chevron = chain.querySelector('path');
    if (!(nextInput instanceof SVGElement) || !(chevron instanceof SVGGraphicsElement)) {
      throw new Error('Missing inline separator or input geometry');
    }
    const input = nextInput.getBoundingClientRect();
    const box = chevron.getBoundingClientRect();
    return Math.abs(box.top + box.height / 2 - input.top - input.height / 2);
  });
  expect(metrics).toBeLessThan(1);
  await expect(inlineLanding.locator('path')).toHaveAttribute('d', /^M5 9v14/);
  const separatorColor = await inlineChain.evaluate(chain => getComputedStyle(chain).stroke);
  await settings.getByRole('radio', { name: 'Connected', exact: true }).click();
  const preview = settings.locator('.notation-preview .combo-connected');
  await expect(preview.locator('.combo-connected-tile')).toHaveCount(4);
  const landing = preview.getByRole('img', { name: 'Landing', exact: true });
  const receiver = preview.locator('.combo-connected-tile').last();
  await expect(landing).toBeVisible();
  await expect(landing).toHaveCSS('background-color', separatorColor);
  const chain = preview.getByRole('img', { name: 'Chain', exact: true });
  expect(await chain.evaluate(mark => getComputedStyle(mark, '::before').backgroundColor)).toBe(separatorColor);
  await expect(receiver).toHaveAttribute('data-leading', 'landing');
  await expect(receiver).toHaveAttribute('data-trailing', 'finish');
  const seam = await landing.evaluate(mark => {
    const tile = mark.parentElement;
    if (!tile) throw new Error('Missing outgoing tile');
    const box = mark.getBoundingClientRect();
    const outgoing = tile.getBoundingClientRect();
    return { edge: getComputedStyle(mark).clipPath, fullHeight: box.height === outgoing.height, attached: box.right === outgoing.right };
  });
  expect(seam.edge).toMatch(/^polygon/);
  expect(seam.fullHeight && seam.attached).toBe(true);
  expect(await receiver.evaluate(tile => getComputedStyle(tile, '::before').content)).toBe('none');
  expect(await receiver.evaluate(tile => getComputedStyle(tile, '::after').height === getComputedStyle(tile).height)).toBe(true);
  await settings.getByRole('button', { name: 'Done', exact: true }).click();

  await page.reload();
  settings = await notationSettings();
  await expect(settings.getByRole('radio', { name: 'Connected', exact: true })).toBeChecked();
  await settings.getByRole('radio', { name: 'Inline', exact: true }).click();
  await expect(settings.locator('.notation-preview .combo-connected')).toHaveCount(0);
  await expect(settings.getByRole('img', { name: 'Chain', exact: true })).toHaveAttribute('height', '32');
});
