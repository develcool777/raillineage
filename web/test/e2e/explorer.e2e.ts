import type { Page } from '@playwright/test';
import { expect, test } from '../support/browser.utils';

/** A city whose page every test opens: one network, a few lines, a long history. */
const CITY = '/kyiv/';

/** Its lines, as people say them, each named in words, never a code: a pattern. */
const LINES = '(Sviatoshynsko-Brovarska|Obolonsko-Teremkivska|Syretsko-Pecherska) line';

/**
 * Where the address says the map is in time.
 *
 * @param page - The page.
 * @returns Its `at` parameter, or `null` where the map rests at today.
 */
const linkedMoment = (page: Page): string | null => new URL(page.url()).searchParams.get('at');

/**
 * Opens the city, and waits for its map to be ready: its time control beneath it.
 *
 * @param page - The page.
 */
const openCity = async (page: Page): Promise<void> => {
  await page.goto(CITY);
  await expect(page.getByRole('region', { name: 'Map' })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Show the network on a date' })).toBeVisible();
};

test.describe('Explorer', () => {
  test('opens a city on its map, at today, with its lines listed', async ({ page }) => {
    await openCity(page);

    await expect(page.getByRole('button', { name: 'Lines', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('region', { name: 'Panel' }).getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('paragraph').filter({ hasText: /^Today$/ })).toBeVisible();
    expect(linkedMoment(page)).toBeNull();
  });

  test('steps back a change, and a reload comes back to the same moment', async ({ page }) => {
    await openCity(page);

    await page.getByRole('button', { name: 'Previous change' }).click();
    await expect.poll(() => linkedMoment(page)).not.toBeNull();
    const moment = linkedMoment(page);
    const year = await page.getByRole('slider', { name: 'Show the network on a date' }).getAttribute('aria-valuenow');

    await page.reload();
    await expect(page.getByRole('region', { name: 'Map' })).toBeVisible();

    await expect(page.getByRole('slider', { name: 'Show the network on a date' })).toHaveAttribute('aria-valuenow', year ?? '');
    expect(linkedMoment(page)).toBe(moment);
  });

  test('shows the day the map is at, its day, month and year, on the card and on the timeline', async ({ page }) => {
    await page.goto(`${CITY}?at=1975-06-15`);

    const card = page.getByRole('paragraph').filter({ hasText: /^15 June/ });
    await expect(card).toBeVisible();
    await expect(card.getByRole('img', { name: '1975' })).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Show the network on a date' })).toHaveAttribute('aria-valuetext', '15 June 1975');
  });

  test('plays on from the moment shown', async ({ page }) => {
    await openCity(page);
    await page.getByRole('button', { name: 'Previous change' }).click();
    await expect.poll(() => linkedMoment(page)).not.toBeNull();
    const moment = linkedMoment(page);

    await page.getByRole('button', { name: 'Play', exact: true }).click();

    await expect.poll(() => linkedMoment(page)).not.toBe(moment);
  });

  test.describe("a playing change's line", () => {
    test('shows a line whose name is a code in a badge beside the caption', async ({ page }) => {
      await page.goto('/budapest/?at=1896-01-01');
      await page.getByRole('button', { name: 'Play', exact: true }).click();

      await expect(page.getByRole('img', { name: 'M1 line', exact: true })).toHaveText('M1');
    });

    test("names a line whose name is a word in the caption's words, with no badge", async ({ page }) => {
      await page.goto(`${CITY}?at=1959-12-31`);
      await page.getByRole('button', { name: 'Play', exact: true }).click();

      await expect(page.getByRole('paragraph').filter({ hasText: new RegExp(`^${LINES} · `) })).toBeVisible();
      await expect(page.getByRole('img', { name: new RegExp(`^${LINES}$`) })).toHaveCount(0);
    });
  });

  test('keeps the section and the station open in the address, across a reload', async ({ page }) => {
    await openCity(page);

    await page.getByRole('button', { name: 'Stations', exact: true }).click();
    await expect(page).toHaveURL(/[?&]tab=stations/);
    await page.reload();

    await expect(page.getByRole('button', { name: 'Stations', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('answers an address with no city as not found', async ({ request }) => {
    const response = await request.get('/nowhere/');

    expect(response.status()).toBe(404);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('fits the city page to the screen, its panel a sheet', async ({ page }) => {
      await openCity(page);

      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
      await expect(page.getByRole('dialog', { name: 'Panel' })).toBeAttached();
    });

    test("ends an open section's list at the screen's foot, so its last row can be scrolled to", async ({ page }) => {
      await openCity(page);
      const sheet = page.getByRole('dialog', { name: 'Panel' });
      await sheet.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Stations' }).click();
      const list = sheet.locator('.overflow-y-auto').first();
      await expect(list).toBeVisible();

      // Polled: the sheet slides up to its snap before it rests there.
      await expect.poll(() => list.evaluate(element => element.getBoundingClientRect().bottom - window.innerHeight)).toBeLessThanOrEqual(0);
    });
  });
});
