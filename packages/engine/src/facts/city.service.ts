import type { City } from '@raillineage/parser/city.types';
import type { LineId, PlanId } from '@raillineage/parser/network.types';
import type { BuiltPlan } from '@raillineage/parser/plan.types';
import { buildPlan } from '@raillineage/parser/plan.utils';
import { NetworkEngine } from '../engine/engine.service.ts';
import type { ShownCity } from './networks.types';
import { withLinesHidden } from './networks.utils.ts';

/** Each city's engine, made the first time its facts are asked for, and kept while the city is. */
const ENGINES = new WeakMap<City, CityEngine>();

/**
 * A value kept by its key: the one kept, or made now and kept.
 *
 * @param kept - The values kept, by key.
 * @param key - The key.
 * @param make - Makes the value, the first time it is asked for.
 * @returns The value.
 */
const keptIn = <Value>(kept: Map<string, Value>, key: string, make: () => Value): Value => {
  const known = kept.get(key);
  if (known !== undefined) return known;
  const made = make();
  kept.set(key, made);
  return made;
};

/**
 * The engine's one instance for a city (`CityEngine.for`, which `NetworkFacts.create` asks): the city as
 * each set of lines hidden shows it, each of its plans built on that, and the raw network through time
 * of each (`NetworkEngine`), each made the first time it is asked for and kept, so whoever asks about
 * the city (the explorer, its video, its overview, a data command) shares them, and a plan is built
 * once. What shows the city is the asker's: its plan, its lines hidden, its day.
 */
export class CityEngine {
  /** The city as stored, every line and plan in it. */
  public readonly city: City;
  /** The city as shown with some lines hidden, by those lines. */
  private readonly shownBy = new Map<string, ShownCity>();
  /** Each plan built on the city as shown, by the lines hidden and the plan. */
  private readonly builds = new Map<string, BuiltPlan>();
  /** The raw network of each way the city is shown, by the lines hidden and the plan built on it, if any. */
  private readonly engines = new Map<string, NetworkEngine>();

  /** @param city - The city, as the parser reads it. */
  private constructor(city: City) {
    this.city = city;
  }

  /**
   * A city's engine: the one made for it, or, the first time, a new one.
   *
   * @param city - The city, as the parser reads it.
   * @returns Its engine.
   */
  public static for(city: City): CityEngine {
    const known = ENGINES.get(city);
    if (known) return known;
    const engine = new CityEngine(city);
    ENGINES.set(city, engine);
    return engine;
  }

  /**
   * The city with some lines hidden, as if they were not there (`withLinesHidden`).
   *
   * @param hidden - The lines hidden, in the city's order.
   * @returns The city as shown, and the years each line left is out.
   */
  public shown(hidden: readonly LineId[]): ShownCity {
    return keptIn(this.shownBy, hidden.join(' '), () => withLinesHidden(this.city, hidden));
  }

  /**
   * One of the city's plans built on it as shown (`buildPlan`).
   *
   * @param hidden - The lines hidden, in the city's order.
   * @param plan - The plan: one the city as shown has.
   * @returns The plan built.
   */
  public built(hidden: readonly LineId[], plan: PlanId): BuiltPlan {
    return keptIn(this.builds, `${hidden.join(' ')}|${plan}`, () => buildPlan(this.shown(hidden).city, plan));
  }

  /**
   * The raw network through time of the city as shown, a plan built on it or none.
   *
   * @param hidden - The lines hidden, in the city's order.
   * @param plan - The plan built on it, one the city as shown has, or none.
   * @returns Its engine.
   */
  public engine(hidden: readonly LineId[], plan: PlanId | null): NetworkEngine {
    return keptIn(this.engines, `${hidden.join(' ')}|${plan ?? ''}`, () => {
      const { city, gaps } = this.shown(hidden);
      return new NetworkEngine(city, plan === null ? null : this.built(hidden, plan), gaps);
    });
  }
}
