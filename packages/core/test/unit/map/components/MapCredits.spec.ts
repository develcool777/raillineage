import type { Credit } from '@raillineage/map/transitMap.types';
import { screen } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import { defineComponent, h } from 'vue';
import MapCredits from '../../../../src/map/components/MapCredits.vue';
import { renderInApp } from '../../../support/component.utils';

/** What a map owes: one credit with its source, one without. */
const CREDITS: Credit[] = [{ text: '© OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' }, { text: 'Tiles by a basemap' }];

describe('MapCredits', () => {
  test('links each credit to its source where it has one, a dot between them', () => {
    renderInApp(MapCredits, { credits: CREDITS });
    const link = screen.getByRole('link', { name: '© OpenStreetMap contributors' });

    expect(link.getAttribute('href')).toBe('https://www.openstreetmap.org/copyright');
    expect(link.getAttribute('class')).toBe('text-primary hover:underline');
    expect(link.closest('p')?.textContent).toBe('© OpenStreetMap contributors · Tiles by a basemap');
  });

  test('leaves its links the colour of its text, plain, for a frame nothing is clicked on', () => {
    renderInApp(MapCredits, { credits: CREDITS, plain: true });

    expect(screen.getByRole('link').getAttribute('class')).toBe('');
  });

  test('ends with what the app adds after them, a dot between', () => {
    const withAbout = defineComponent({
      setup: () => () => h(MapCredits, { credits: CREDITS }, { default: () => h('a', { href: '/about' }, 'About') }),
    });
    renderInApp(withAbout, {});

    expect(screen.getByRole('link', { name: 'About' }).closest('p')?.textContent).toBe('© OpenStreetMap contributors · Tiles by a basemap · About');
  });
});
