import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { screen } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import { renderInApp } from '@test/support/component.utils';
import LineView from '~/features/explorer/lines/components/LineView.vue';
import { PAGE_NAME_LEAD } from '~/utils/stationNames.constants';
import { stationNamerOf } from '~/utils/stationNames.utils';

/**
 * A line's view on a date, as the explorer opens it on the test network.
 *
 * @param line - The line.
 * @param date - The date shown.
 * @returns The view, rendered.
 */
const renderLineOn = (line: string, date: string) => {
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
  const then = facts.asOf(facts.playheads.on(toTimestamp(date)));
  return renderInApp(LineView, { line: then.line(lineId(line)), names: stationNamerOf(then, PAGE_NAME_LEAD), changes: [] });
};

describe('LineView', () => {
  test('lists its stops while it is open', async () => {
    await renderLineOn('blue', '1935-01-01');

    expect(screen.getByRole('list', { name: 'Blue stops' })).toBeTruthy();
    expect(screen.queryByText('Not open yet')).toBeNull();
  });

  // Blue, away from its one stretch 1940–1945, closed for good in 1950; green opens in 1970.
  test.each([
    ['blue', '1942-01-01', 'Closed until January 1945'],
    ['blue', '1955-01-01', 'Closed in 1950'],
    ['green', '1965-01-01', 'Not open yet'],
  ])('says what %s is on %s where its stops would be: %s', async (line, date, said) => {
    await renderLineOn(line, date);

    expect(screen.getByText(said)).toBeTruthy();
    expect(screen.queryByRole('list', { name: / stops$/ })).toBeNull();
  });
});
