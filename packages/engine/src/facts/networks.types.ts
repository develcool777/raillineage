import type { City } from '@raillineage/parser/city.types';
import type { LineId } from '@raillineage/parser/network.types';
import type { LineGap } from '../engine/engine.types';

/** The city with some lines hidden, and the stretches of time each line left is out with them: what the engine is made from. */
export type ShownCity = {
  city: City;
  /** The years each line was drawn as a line hidden (an alias), by line. */
  gaps: Map<LineId, LineGap[]>;
};
