import { ENGINE } from './engine.constants.ts';
import type { NetworkEngine } from './engine.service';

/**
 * The raw network behind a network's facts, the one they answer from: the engine's own, which no other
 * package can import (it is not among the engine's exports), for its tests to check from within what no
 * fact says. Everyone else asks the facts.
 *
 * @param facts - The facts.
 * @returns Their engine.
 */
export const engineOf = (facts: { readonly [ENGINE]: NetworkEngine }): NetworkEngine => facts[ENGINE];
