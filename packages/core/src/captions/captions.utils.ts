import type { StepInfo } from '@raillineage/engine/facts.types';
import type { ChangeGlyph } from './captions.types';

/**
 * A change's status sample, by what it does: opens, back in service, closed for a while or for good, a
 * name changed; a plan's opening drawn as plans are.
 *
 * @param change - The change.
 * @returns Its glyph.
 */
export const changeGlyphOf = (change: StepInfo): ChangeGlyph => {
  switch (change.kind) {
    case 'open':
    case 'infill': {
      return change.time === null ? 'planned' : 'opens';
    }
    case 'resume':
    case 'stationResume':
    case 'identity': {
      return 'service';
    }
    case 'suspend':
    case 'stationSuspend': {
      return 'paused';
    }
    case 'close':
    case 'stationClose': {
      return 'gone';
    }
    case 'rename': {
      return 'renamed';
    }
  }
};
