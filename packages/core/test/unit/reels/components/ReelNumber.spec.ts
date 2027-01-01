import { screen } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import ReelNumber from '../../../../src/reels/components/ReelNumber.vue';
import { renderInApp } from '../../../support/component.utils';

describe('ReelNumber', () => {
  test('is read out as the number it comes to, its thousands parted, never as its reels', () => {
    renderInApp(ReelNumber, { count: { now: 1283.6, before: 1280 } });

    expect(screen.getByRole('img', { name: '1,284' })).toBeTruthy();
  });

  test("leaves a year's thousands whole, and writes the last of a number's digits after its point", () => {
    renderInApp(ReelNumber, { count: { now: 1995, before: 1995 }, ungrouped: true });
    expect(screen.getByRole('img', { name: '1995' })).toBeTruthy();

    renderInApp(ReelNumber, { count: { now: 425, before: 425 }, decimals: 1 });
    expect(screen.getByRole('img', { name: '42.5' }).textContent).toContain('.');
  });
});
