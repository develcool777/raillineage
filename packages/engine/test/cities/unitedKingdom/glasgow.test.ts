import { lineId, stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { cityNetwork } from '../../support/cities.utils';
import { factsOf } from '../../support/facts.utils';

describe('Glasgow', () => {
  describe('trains', () => {
    const facts = factsOf(cityNetwork('glasgow'));
    const service = facts.asOf(facts.playheads.end()).trains();

    test('takes about the 24 minutes a real train takes round the circle', () => {
      const laps = service.routes.map(({ ride }) => ride.seconds / 60);
      expect(laps).toEqual([expect.closeTo(24, 0), expect.closeTo(24, 0)]);
    });

    test('runs the Outer Circle clockwise and the Inner anticlockwise, each one way only', () => {
      const swept = (line: string) => {
        const { run } = service.routes.find(route => route.run.line === lineId(line))!;
        const points = run.legs.map(({ segment, forward }) => (forward ? segment.coordinates : segment.reversedCoordinates)[0]!);
        let area = 0;
        for (const [place, [fromX, fromY]] of points.entries()) {
          const [toX, toY] = points[place + 1] ?? points[0] ?? [fromX, fromY];
          area += fromX * toY - toX * fromY;
        }
        return run.oneWay ? Math.sign(area) : 0;
      };
      expect(swept('outer')).toBe(-1);
      expect(swept('inner')).toBe(1);
    });

    test('rides each circle only its own way: the neighbour one way by the Inner, the other way by the Outer', () => {
      const today = facts.today();
      const ridden = (from: string, to: string) =>
        today.routes(stationId(from), stationId(to))[0]?.legs.map(leg => (leg.kind === 'ride' ? leg.line.id : 'walk'));
      expect(ridden('hillhead', 'kelvinhall')).toEqual(['inner']);
      expect(ridden('kelvinhall', 'hillhead')).toEqual(['outer']);
    });

    test('says only the stop each circle goes on to, not the one it came from', () => {
      const directions = facts.today().directions(stationId('hillhead'));
      expect(directions.get(lineId('outer'))).toMatchObject([{ previous: null, next: { id: 'kelvinbridge' } }]);
      expect(directions.get(lineId('inner'))).toMatchObject([{ previous: null, next: { id: 'kelvinhall' } }]);
    });

    test('never takes a train out of sight, there being no terminus', () => {
      expect(service.placesAt(600)).toHaveLength(service.fleet);
      expect(service.placesAt(1234)).toHaveLength(service.fleet);
    });
  });
});
