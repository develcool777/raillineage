import { asCity, lineId, planId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { CityEngine } from '../../../src/facts/city.service';
import { hiddenNetwork } from '../../support/factories/hiddenNetwork.utils';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

describe('CityEngine', () => {
  test('is one for a city, whoever asks, and another for another city', () => {
    const city = asCity(tinyNetwork());
    expect(CityEngine.for(city)).toBe(CityEngine.for(city));
    expect(CityEngine.for(asCity(tinyNetwork()))).not.toBe(CityEngine.for(city));
  });

  test('shows the city with some lines hidden once for those lines, a plan only they build on gone with them', () => {
    const engine = CityEngine.for(asCity(hiddenNetwork()));
    const shown = engine.shown([lineId('grey')]);
    expect(engine.shown([lineId('grey')])).toBe(shown);
    expect(shown.city.lines).not.toHaveProperty('grey');
    expect(shown.city.plans).not.toHaveProperty('grey-on');
    expect(engine.shown([]).city.lines).toHaveProperty('grey');
  });

  test('builds each plan once on the city as shown, and makes the network of each way it is shown once, on the plan built', () => {
    const engine = CityEngine.for(asCity(tinyNetwork()));
    const built = engine.built([], planId('extension'));
    expect(engine.built([], planId('extension'))).toBe(built);
    const planned = engine.engine([], planId('extension'));
    expect(engine.engine([], planId('extension'))).toBe(planned);
    expect(planned.index.city).toBe(built.city);
    const plain = engine.engine([], null);
    expect(plain).not.toBe(planned);
    expect(plain.index.city).toBe(engine.shown([]).city);
  });
});
