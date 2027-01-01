import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { LineId } from '@raillineage/parser/network.types';
import type { Minimap } from '../minimap/minimap.service';
import type { MotionLayer } from '../motion/motion.service';
import type { PlayPosition } from '../playback/position.service';
import type { MapText } from '../transitMap.types';
import type { ActiveStepLayer, NetworkLayer } from './network.service';
import type { PillLayer } from './pills.service';
import type { MoverKind } from './stack.types';
import type { StationLayer } from './stations.service';

/** What draws each frame: the network's facts, where its play stands, and the layers drawn on. */
export type FrameParts = {
  /** The network's facts: what the map draws at the moment the play stands at, and its trains. */
  facts: NetworkFacts;
  /** Where the play stands, at the time the map is given: what each frame draws. */
  position: PlayPosition;
  network: NetworkLayer;
  activeStep: ActiveStepLayer;
  stations: StationLayer;
  /** When each stretch closed for a spell is back, written on it. */
  pills: PillLayer;
  /** What moves on the map every frame. */
  motion: MotionLayer<MoverKind>;
  /** Whether trains are to run. */
  showTrains: () => boolean;
  /** Whether the frame is a film's (`MapProps.film`): drawn whole as the film has it at its time, the minimap too. */
  filmed: () => boolean;
  /** The overview inset, if there is one: it shows the network and the change playing. */
  minimap: Pick<Minimap, 'setNetwork' | 'setActive' | 'flush'> | null;
  /** A line's own colour in the current theme. */
  baseColor: (line: LineId) => string;
  /** The words it draws, the app's (`MapProps.text`). */
  text: () => MapText;
};

/** What a frame drew that the map tells the app. */
export type FrameOutcome = {
  /** The selected station is not on the map this frame: gone, or not yet open. */
  selectionGone: boolean;
  /** The network on the map was built again: its lines may be drawn as others now. */
  refreshed: boolean;
};
