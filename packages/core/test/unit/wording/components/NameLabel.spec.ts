import { screen } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import NameLabel from '../../../../src/wording/components/NameLabel.vue';
import { renderInApp } from '../../../support/component.utils';

describe('NameLabel', () => {
  test("writes a name, then its other languages' apart, heard apart too", () => {
    renderInApp(NameLabel, { names: { name: 'Riverside', otherNames: ['Rivière', 'Fluss'] }, tag: 'h2' });

    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Riverside, Rivière, Fluss');
  });

  test('writes a name with no other alone', () => {
    renderInApp(NameLabel, { names: { name: 'Riverside', otherNames: [] }, inline: true });

    expect(screen.getByText('Riverside').parentElement?.textContent).toBe('Riverside');
  });
});
