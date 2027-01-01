import type { StationId } from '@raillineage/parser/network.types';
import { pushTo } from '@raillineage/utils/collection.utils';
import type { Names } from '../facts/facts.types';
import type { RenameStep, Step } from './engine.types';
import type { NetworkIndex } from './index.service';

/**
 * What each station is called at a cursor on a date: by the date, but a rename of that date waits for
 * its own step, as a day's renames come one at a time. The facts name a station by it (`FactsAt.names`,
 * `NetworkFacts.namesAt`), and the map's labels and the captions through them.
 */
export class StationNames {
  /** The network, indexed. */
  private readonly index: NetworkIndex;
  /** Per station, the steps renaming it, in order. */
  private readonly renames = new Map<StationId, RenameStep[]>();

  /**
   * @param index - The network, indexed.
   * @param steps - Its history as steps.
   */
  public constructor(index: NetworkIndex, steps: readonly Step[]) {
    this.index = index;
    for (const step of steps) if (step.kind === 'rename') pushTo(this.renames, step.station, step);
  }

  /**
   * The date a station is named on, at a cursor on a date: that date, but the day before a rename of
   * its own that has yet to play.
   *
   * @param station - A station id.
   * @param cursor - The cursor.
   * @param time - The date's timestamp.
   * @returns The timestamp its names are read at.
   */
  public namedOn(station: StationId, cursor: number, time: number): number {
    const waiting = this.renames.get(station)?.find(step => step.index >= cursor);
    return waiting === undefined ? time : Math.min(time, waiting.time - 1);
  }

  /**
   * A station's names at a cursor on a date: a rename shows once its step has played.
   *
   * @param station - A station id.
   * @param cursor - The cursor.
   * @param time - The date's timestamp.
   * @returns Its names then.
   */
  public ofStation(station: StationId, cursor: number, time: number): Names {
    return this.index.stationNames(station, this.namedOn(station, cursor, time));
  }
}
