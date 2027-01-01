import userEvent from '@testing-library/user-event';
import { screen } from '@testing-library/vue';
import { describe, expect, test, vi } from 'vitest';
import type { ListedCity } from '../../../../src/cities/cities.types';
import CitySelect from '../../../../src/cities/components/CitySelect.vue';
import { renderInApp } from '../../../support/component.utils';

/** Three cities in two countries, one never built. */
const CITIES: ListedCity[] = [
  { id: 'a', name: 'A', country: 'North', networks: ['Metro', 'Tram'], openedYear: 1990, planOnly: false, plans: 1, lines: 3, stations: 20 },
  { id: 'b', name: 'B', country: 'South', networks: ['Metro'], openedYear: null, planOnly: true, plans: 1, lines: 1, stations: 4 },
  { id: 'c', name: 'C', country: 'North', networks: ['Metro'], openedYear: 2001, planOnly: false, plans: 0, lines: 1, stations: 6 },
];

describe('CitySelect', () => {
  test('shows the city picked, by its name', () => {
    renderInApp(CitySelect, { city: 'c', cities: CITIES, open: false });

    expect(screen.getByRole('button', { name: 'City' }).textContent).toContain('C');
  });

  test('lists each city under its country, with what its lines run as and how many, and picks one by its id', async () => {
    const onCity = vi.fn();
    const onUpdateOpen = vi.fn();
    renderInApp(CitySelect, { city: 'a', cities: CITIES, open: true, onCity, 'onUpdate:open': onUpdateOpen });

    const options = await screen.findAllByRole('option');
    expect(options.map(option => option.textContent)).toEqual(['AMetro · Tram3 lines', 'CMetro1 line', 'BA plan, never built1 line']);
    expect(screen.getByText('North')).toBeTruthy();
    expect(screen.getByText('South')).toBeTruthy();

    await userEvent.setup().click(screen.getByRole('option', { name: /^B/ }));
    expect(onCity).toHaveBeenCalledWith('b');
  });
});
