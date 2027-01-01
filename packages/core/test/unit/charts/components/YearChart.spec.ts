import { fireEvent, screen, within } from '@testing-library/vue';
import { describe, expect, test, vi } from 'vitest';
import YearChart from '../../../../src/charts/components/YearChart.vue';
import type { YearPoint } from '../../../../src/charts/yearChart.types';
import { renderInApp } from '../../../support/component.utils';

/** A network's stations year by year: two more each year, from 1960 to 2026. */
const POINTS: YearPoint[] = Array.from({ length: 67 }, (_, place) => ({ year: 1960 + place, value: place * 2 }));

/**
 * A count of stations, as the readout writes it.
 *
 * @param value - The count.
 * @returns It, said.
 */
const stations = (value: number): string => `${value} stations`;

/**
 * The words the chart draws, its axes' labels, in their order.
 *
 * @param container - Where it is rendered.
 * @returns Each label.
 */
const labelsIn = (container: Element): (string | null)[] => [...container.querySelectorAll(':scope svg text')].map(label => label.textContent);

describe('YearChart', () => {
  test('labels its years at round ones, and its values as its axis writes them, up to a round one', () => {
    const { container } = renderInApp(YearChart, { points: POINTS, label: 'Stations', format: stations, axisFormat: String, height: 200, summary: 'Growth' });

    expect(labelsIn(container)).toEqual(['1960', '1970', '1980', '1990', '2000', '2010', '2020', '0', '50', '100', '150']);
    expect(screen.getByRole('img', { name: 'Growth' })).toBeTruthy();
  });

  test('writes its values on its axis as its readout does, when told no other way', () => {
    const { container } = renderInApp(YearChart, { points: POINTS, label: 'Stations', format: stations, height: 200, summary: 'Growth' });

    expect(labelsIn(container).slice(-4)).toEqual(['0 stations', '50 stations', '100 stations', '150 stations']);
  });

  test("draws its line in its series' colour over its grid, the area under it fading down in the same colour", () => {
    const { container } = renderInApp(YearChart, { points: POINTS, label: 'Stations', format: stations, height: 200, summary: 'Growth' });

    const line = container.querySelector('path[stroke="var(--ts-chart-1)"]');
    expect(line?.getAttribute('stroke-width')).toBe('2');
    expect(line?.getAttribute('d')).toMatch(/^M[\d.,L]+$/);
    const gradient = container.querySelector('linearGradient');
    expect([gradient?.getAttribute('x2'), gradient?.getAttribute('y2')]).toEqual(['0%', '100%']);
    expect([...(gradient?.querySelectorAll('stop') ?? [])].map(stop => [stop.getAttribute('stop-color'), stop.getAttribute('stop-opacity')])).toEqual([
      ['var(--ts-chart-1)', '0.4'],
      ['var(--ts-chart-1)', '0.05'],
    ]);
    expect(container.querySelector(`path[fill="url(#${CSS.escape(gradient?.id ?? '')})"]`)?.getAttribute('d')).toMatch(/^M[\d.,L]+/);
    expect(container.querySelectorAll(':scope .ts-chart__grid line')).toHaveLength(4);
  });

  test('reads out the year under the pointer, to the eye and to a screen reader, marked by a rule down to it, and picks it on a click', async () => {
    const onPick = vi.fn();
    const { container } = renderInApp(YearChart, { points: POINTS, label: 'Stations', format: stations, height: 200, summary: 'Growth', onPick });
    const chart = screen.getByRole('img', { name: 'Growth' });
    // Over 1990's label, at the chart's top, far above the line: the year is the pointer's, however far it is from the line.
    const where = { clientX: Number(within(chart).getByText('1990').getAttribute('x')), clientY: 12, pointerType: 'mouse' };

    await fireEvent.pointerMove(chart, where);

    await expect(screen.findByText('60 stations')).resolves.toBeTruthy();
    // The readout's title, beside the axis's label.
    expect(screen.getAllByText('1990')).toHaveLength(2);
    // What a screen reader says of it: the year, the measure and its value.
    expect(screen.getByRole('tooltip').textContent).toBe('1990, Stations 60');
    expect(container.querySelector('.ts-chart__crosshair-rule--x')).not.toBeNull();
    expect(container.querySelector('.ts-chart__crosshair-rule--y')).toBeNull();
    await fireEvent.click(chart, where);
    expect(onPick).toHaveBeenCalledWith(1990);
  });

  test('reads out the year nearest the pointer along its axis, however far apart its years are', async () => {
    // Three decades' stations: years far apart, as a decade chart's are.
    const decades: YearPoint[] = [
      { year: 1960, value: 0 },
      { year: 1990, value: 10 },
      { year: 2020, value: 132 },
    ];
    renderInApp(YearChart, { points: decades, label: 'Stations', format: stations, height: 200, summary: 'Growth' });
    const chart = screen.getByRole('img', { name: 'Growth' });
    const xOf = (year: string): number => Number(within(chart).getByText(year).getAttribute('x'));
    const between = (share: number): number => xOf('1990') + (xOf('2020') - xOf('1990')) * share;

    // Over a hundred pixels from either year, and from the line.
    await fireEvent.pointerMove(chart, { clientX: between(0.4), clientY: 12, pointerType: 'mouse' });
    await expect(screen.findByText('10 stations')).resolves.toBeTruthy();
    await fireEvent.pointerMove(chart, { clientX: between(0.6), clientY: 12, pointerType: 'mouse' });
    await expect(screen.findByText('132 stations')).resolves.toBeTruthy();
  });
});
