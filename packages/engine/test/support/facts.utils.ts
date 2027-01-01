import type { City } from '@raillineage/parser/city.types';
import type { PlanId } from '@raillineage/parser/network.types';
import { NetworkFacts } from '../../src/facts/facts.service';
import type { FactsAt } from '../../src/facts/moment.service';

/** Today, for every network in the tests: 1 January 2026. */
const TEST_TODAY = Date.UTC(2026, 0, 1);

/**
 * A city's facts, today 1 January 2026.
 *
 * @param city - The city.
 * @param plan - One of its plans to build on it.
 * @returns Its facts.
 */
export const factsOf = (city: City, plan?: PlanId): NetworkFacts => NetworkFacts.create(city, { ...(plan && { plan }), today: TEST_TODAY });

/**
 * A city's facts with lines hidden other than those it hides at first, today 1 January 2026.
 *
 * @param city - The city.
 * @param hidden - Its lines hidden, by line or network: none for everything shown.
 * @param plan - One of its plans to build on it.
 * @returns Its facts.
 */
export const factsHiding = (city: City, hidden: readonly string[], plan?: PlanId): NetworkFacts =>
  NetworkFacts.create(city, { ...(plan && { plan }), hidden, today: TEST_TODAY });

/**
 * How many of a network's changes have a date: all but a plan's, which come after them.
 *
 * @param facts - The network's facts.
 * @returns The count.
 */
export const datedCountOf = (facts: NetworkFacts): number => facts.changes().filter(change => change.time !== null).length;

/**
 * The network's questions answered at the end of a day, or at its end (every change played, a plan's too).
 *
 * @param facts - The network's facts.
 * @param when - A timestamp, or `end`.
 * @returns The questions, answered then.
 */
export const questionsOn = (facts: NetworkFacts, when: number | 'end'): FactsAt =>
  facts.asOf(when === 'end' ? facts.playheads.end() : facts.playheads.on(when));
