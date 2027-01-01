import { screen } from '@testing-library/vue';
import { describe, expect, test } from 'vitest';
import ChangeCaption from '../../../../src/captions/components/ChangeCaption.vue';
import { renderInApp } from '../../../support/component.utils';
import { changeAt } from '../../../support/factories/change.utils';

describe('ChangeCaption', () => {
  test("says what happened, to what and when, beside its line's badge, named for the line", () => {
    renderInApp(ChangeCaption, { step: changeAt(0, 1935, { badge: 'R', title: 'A – B' }), planName: 'Plan', size: 'site' });

    expect(screen.getByRole('img', { name: 'Red line' }).textContent.trim()).toBe('R');
    expect(['Opens', 'A – B', '1 June 1935'].map(text => screen.getByText(text).textContent)).toEqual(['Opens', 'A – B', '1 June 1935']);
  });

  test('names a line with no badge in what happened, and says a planned change by its plan', () => {
    renderInApp(ChangeCaption, { step: changeAt(1, null, { title: 'C – D', detail: 'on the Red line and Blue line' }), planName: 'Plan', size: 'video' });

    expect(screen.queryByRole('img')).toBeNull();
    expect(['Red line · Opens', 'C – D', 'Plan · on the Red line and Blue line'].map(text => screen.getByText(text).textContent)).toEqual([
      'Red line · Opens',
      'C – D',
      'Plan · on the Red line and Blue line',
    ]);
  });
});
