import { NetworkFacts } from '@raillineage/network/facts.service';
import type { NameLead } from '@raillineage/network/facts.types';
import { tinyNetwork } from '@raillineage/network/testing/tinyNetwork';
import { stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { changeAt } from '@test/support/factories/change.utils';
import type { NamedChange } from '~/utils/changes.types';
import {
  captionKickerOf,
  captionMetaOf,
  changeGlyphOf,
  changeHeadingOf,
  changeMarkOf,
  changesByDecade,
  changeSubjectOf,
  namedChangeOf,
} from '~/utils/changes.utils';

const change = (index: number, year: number | null): NamedChange => changeAt(index, year);

describe('ChangesUtils', () => {
  describe('changeMarkOf', () => {
    test('marks a closure, for good or for a spell, a rename, and an opening, or a return, for the rest', () => {
      const kinds = ['open', 'resume', 'infill', 'stationResume', 'identity', 'close', 'suspend', 'stationClose', 'stationSuspend', 'rename'] as const;
      expect(kinds.map(kind => changeMarkOf(changeAt(0, 1900, { kind })))).toEqual([
        'opening',
        'opening',
        'opening',
        'opening',
        'opening',
        'closure',
        'closure',
        'closure',
        'closure',
        'rename',
      ]);
    });
  });

  describe('changesByDecade', () => {
    test('puts each change under its decade, a plan’s under Plan', () => {
      const groups = changesByDecade([change(0, 1863), change(1, 1868), change(2, 1933), change(3, 1933), change(4, null)]);
      expect(groups.map(group => [group.decade, group.changes.map(entry => entry.index)])).toEqual([
        ['1860s', [0, 1]],
        ['1930s', [2, 3]],
        ['Plan', [4]],
      ]);
    });
  });

  describe('changeGlyphOf', () => {
    test("samples each change's status: opening, a plan's dashed, back in service, paused, gone, renamed", () => {
      const kinds = ['open', 'infill', 'resume', 'stationResume', 'identity', 'suspend', 'stationSuspend', 'close', 'stationClose', 'rename'] as const;
      expect(kinds.map(kind => changeGlyphOf(changeAt(0, 1900, { kind })))).toEqual([
        'opens',
        'opens',
        'service',
        'service',
        'service',
        'paused',
        'paused',
        'gone',
        'gone',
        'renamed',
      ]);
      expect([changeGlyphOf(changeAt(0, null)), changeGlyphOf(changeAt(0, null, { kind: 'infill' }))]).toEqual(['planned', 'planned']);
    });
  });

  describe('changeHeadingOf', () => {
    test('names the line, then what happened', () => {
      expect(changeHeadingOf(changeAt(0, 1900, { kicker: 'Extended' }))).toBe('Red line · Extended');
    });
  });

  describe('captionKickerOf', () => {
    test('leaves the line to its badge where it has a code, and names it where its name is a word', () => {
      expect([captionKickerOf(changeAt(0, 1900, { badge: 'M2' })), captionKickerOf(changeAt(0, 1900))]).toEqual(['Opens', 'Red line · Opens']);
    });
  });

  describe('namedChangeOf', () => {
    const facts = NetworkFacts.create(tinyNetwork());
    const namedOfD = (kind: string, lead: NameLead = 'english') => {
      const playing = facts.changes().find(found => found.kind === kind && found.stations.includes(stationId('d')));
      return namedChangeOf(facts, playing!, lead);
    };

    test('names a stretch by its ends and the stations it opens, as they were called then', () => {
      // D opened in 1910 as Old D.
      expect(namedOfD('open')).toMatchObject({ title: 'B – Old D', stationNames: ['Old D'] });
    });

    test('names a station renamed by what it was called and what it is', () => {
      expect(namedOfD('rename')).toMatchObject({ title: 'Old D → D', stationNames: ['D'] });
    });

    test("says each station by the name leading, its own in the city's language where that leads", () => {
      expect(namedOfD('rename', 'local')).toMatchObject({ lineName: 'Червона лінія', title: 'Старий Д → Д', stationNames: ['Д'] });
      expect(namedOfD('rename')).toMatchObject({ lineName: 'Red line' });
    });

    test("says lines redrawn in the data's words", () => {
      const redrawn = facts.changes().find(found => found.kind === 'identity')!;
      expect(namedChangeOf(facts, redrawn, 'english').title).toBe('Pink becomes its own line');
    });
  });

  describe('changeSubjectOf', () => {
    test('says what it happened to, and what else it says', () => {
      expect([changeSubjectOf(changeAt(0, 1900, { title: 'C – B' })), changeSubjectOf(changeAt(0, 1900, { title: 'C – B', detail: 'after 5 years' }))]).toEqual(
        ['C – B', 'C – B · after 5 years'],
      );
    });
  });

  describe('captionMetaOf', () => {
    test("says a change's day, a temporary closure's span with how long it lasts, and a plan's by its name", () => {
      const closure = changeAt(0, null, { kind: 'suspend', time: Date.UTC(2006, 5, 12), until: Date.UTC(2006, 7, 20), detail: '9 weeks' });
      const open = changeAt(3, null, { kind: 'suspend', time: Date.UTC(2006, 5, 12), detail: 'return not announced' });
      const back = changeAt(1, null, { kind: 'resume', time: Date.UTC(2006, 7, 20), detail: 'after 9 weeks' });
      expect([captionMetaOf(closure, 'Plan'), captionMetaOf(open, 'Plan'), captionMetaOf(back, 'Plan'), captionMetaOf(changeAt(2, null), 'Extension')]).toEqual(
        ['12 June – 20 August 2006 · 9 weeks', '12 June 2006 · return not announced', '20 August 2006 · after 9 weeks', 'Extension'],
      );
    });
  });
});
