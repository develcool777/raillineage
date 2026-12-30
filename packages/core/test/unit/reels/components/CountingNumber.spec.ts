import { screen } from '@testing-library/vue';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { nextTick, reactive } from 'vue';
import CountingNumber from '../../../../src/reels/components/CountingNumber.vue';
import { COUNT_MS } from '../../../../src/reels/reels.constants';
import { renderInApp } from '../../../support/component.utils';

describe('CountingNumber', () => {
  // The page's clock, which a recorder moves a frame at a time.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('stands on the value it is first given, and counts on the page’s clock to each it is given after, landing on it', async () => {
    const props = reactive({ value: 100 });
    renderInApp(CountingNumber, props);
    expect(screen.getByRole('img', { name: '100' })).toBeTruthy();

    props.value = 200;
    await nextTick();
    vi.advanceTimersByTime(COUNT_MS / 3);
    await nextTick();
    const counting = Number(screen.getByRole('img').getAttribute('aria-label'));
    expect(counting).toBeGreaterThan(100);
    expect(counting).toBeLessThan(200);

    vi.advanceTimersByTime(COUNT_MS);
    await nextTick();
    expect(screen.getByRole('img', { name: '200' })).toBeTruthy();
  });
});
