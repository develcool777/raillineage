import { expect, test } from '../support/browser.utils';

/** A city whose page the test opens. */
const CITY = '/kyiv/';

// A browser with no WebGL, as one whose graphics acceleration is off, or has given up after its graphics crashed.
test.use({ launchOptions: { args: ['--disable-webgl'] } });

test.describe('Explorer', () => {
  test("says in the map's place that the browser cannot draw it and how to fix that, step by step, its panel still working", async ({ page }) => {
    await page.goto(CITY);

    await expect(page.getByText("Your browser can't draw the map")).toBeVisible();
    await expect(page.getByText('To fix it')).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Quit the browser fully and open it again' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Read its overview' })).toHaveAttribute('href', `${CITY}overview/`);
    await expect(page.getByRole('region', { name: 'Panel' }).getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Show the network on a date' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Zoom in' })).toBeHidden();
  });
});
