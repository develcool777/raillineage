import { screen } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import DecadeChart from '../../../../src/charts/components/DecadeChart.vue';
import { renderInApp } from '../../../support/component.utils';

describe('DecadeChart', () => {
  test('sums up the stations opened by decade, the busiest by name', () => {
    const decades = [
      { decade: 1930, stations: 12 },
      { decade: 1940, stations: 3 },
    ];
    renderInApp(DecadeChart, { decades, busiest: decades[0] ?? null, height: 160 });

    expect(screen.getByLabelText('Stations opened by decade; the most, 12, in the 1930s')).toBeTruthy();
  });
});
