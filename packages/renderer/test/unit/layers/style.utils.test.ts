import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { LineId } from '@raillineage/parser/network.types';
import { asCity, lineId, segmentId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { atZoom, byZoom, colorsAsDrawn, highlightedOpacity, highlightedWidth, offsetFor, resolveLine, sideBySideOffset } from '../../../src/layers/style.utils';
import { UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import { playbackOf, renderStateOf } from '../../support/playback.utils';

describe('LayerStyleUtils', () => {
  describe('byZoom', () => {
    test('interpolates from the whole city at zoom 10 to a neighbourhood at 14, and on to half as much again among the buildings at 16', () => {
      expect(byZoom(1, 3)).toEqual(['interpolate', ['linear'], ['zoom'], 10, 1, 14, 3, 16, 4.5]);
      expect(byZoom(1, ['get', 'width'])).toEqual(['interpolate', ['linear'], ['zoom'], 10, 1, 14, ['get', 'width'], 16, ['*', ['get', 'width'], 1.5]]);
    });
  });

  describe('atZoom', () => {
    test('gives what byZoom draws: in between along the way, held at either end', () => {
      expect([8, 10, 12, 14, 15, 16, 18].map(zoom => atZoom([1, 3], zoom))).toEqual([1, 1, 2, 3, 3.75, 4.5, 4.5]);
    });
  });

  describe('highlightedOpacity', () => {
    test('raises the opacity to full at full highlight, as much as the fade has left', () => {
      expect(highlightedOpacity(0.8)).toEqual(['+', 0.8, ['*', ['get', 'highlight'], expect.closeTo(0.2, 9)]]);
      expect(highlightedOpacity(0.8, 0.5)).toEqual(['+', 0.8, ['*', ['get', 'highlight'], expect.closeTo(0.1, 9)]]);
    });
  });

  describe('highlightedWidth', () => {
    test("widens with the feature's highlight, by less at street zoom", () => {
      expect(highlightedWidth(2, 5)).toEqual(byZoom(['+', 2, ['*', ['get', 'highlight'], 1.6]], ['+', 5, ['*', ['get', 'highlight'], 3]]));
    });
  });

  describe('sideBySideOffset', () => {
    test("moves a line by its slot, about a line's width a slot", () => {
      expect(sideBySideOffset()).toEqual(byZoom(['*', ['get', 'offset'], 2.4], ['*', ['get', 'offset'], 6]));
    });
  });
});

describe('LineStyleUtils', () => {
  describe('resolveLine', () => {
    test('draws a line as the line it is shown as, and blends the colours while it becomes its own', () => {
      const playback = playbackOf(asCity(tinyNetwork()));
      playback.player.seek(playback.facts.playheads.on(toTimestamp('1950-06-01')));
      expect(resolveLine(renderStateOf(playback), lineId('pink'))).toEqual({ id: 'red', color: '#ff0000' });
      playback.player.seek(playback.facts.playheads.on(toTimestamp('2000-01-01')));
      expect(resolveLine(renderStateOf(playback), lineId('pink'))).toEqual({ id: 'pink', color: '#ff88cc' });
      // Pink's own colour fades in from red's as its identity step plays.
      const identity = playback.timeline.steps.find(step => step.kind === 'identity')!;
      playback.player.seek(playback.facts.playheads.before(identity.index));
      const blended = (progress: number) => resolveLine({ ...renderStateOf(playback), base: { ...UNTOUCHED_BASE, blend: progress } }, lineId('pink')).color;
      expect([blended(0), blended(0.5), blended(1)]).toEqual(['#ff0000', '#ff4466', '#ff88cc']);
    });
  });

  describe('colorsAsDrawn', () => {
    test("colours a line by who it is, blending as resolveLine does, each line's colour worked out once a frame", () => {
      const playback = playbackOf(asCity(tinyNetwork()));
      const asked: LineId[] = [];
      const state = { ...renderStateOf(playback), base: { stepping: true, blend: 0.5 } };
      const colorOf = colorsAsDrawn({
        ...state,
        baseColor: line => {
          asked.push(line);
          return playback.index.lineOf(line).color;
        },
      });
      const pink = { id: lineId('pink'), previousId: lineId('red') };
      expect([colorOf(pink), colorOf(pink), colorOf({ id: lineId('blue') })]).toEqual(['#ff4466', '#ff4466', '#0000ff']);
      expect(asked).toEqual(['red', 'pink', 'blue']);
    });
  });

  describe('offsetFor', () => {
    test('puts lines side by side about the middle, in the direction of travel', () => {
      const playback = playbackOf(asCity(tinyNetwork()));
      const segment = playback.facts.trackOf(segmentId('a', 'b'));
      const lines = ['red', 'blue', 'green'].map(lineId);
      const sideBySide = new Map([[segment.id, lines]]);
      expect(lines.map(line => offsetFor(sideBySide, segment, line))).toEqual([-1, 0, 1].map(slot => slot * segment.travel));
      expect(offsetFor(new Map(), segment, lineId('red'))).toBe(0);
    });
  });
});
