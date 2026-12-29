/** Where `NetworkFacts` holds its engine: only `engineOf` names it, and nothing outside the engine can import either. */
export const ENGINE = Symbol('engine');

/** How finely a change's progress is said: to the hundredth, as far as a link names it or the map tells it. */
export const PROGRESS_STEPS = 100;
