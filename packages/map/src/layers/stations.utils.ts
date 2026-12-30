import { clamp } from '@raillineage/utils/number.utils';
import { easeOutBack } from '../support/drawing.utils';
import { POP_IN_SECONDS, PULSE_GROWTH, PULSE_SECONDS } from './ids.constants';
import type { PulseLook, StationLook } from './snapshot.types';

/**
 * How a station's dot shows some time after the step playing brought it onto the map: growing a little
 * past its size and back, and showing, over `POP_IN_SECONDS`; one on the map before the step, whole.
 *
 * @param seconds - Seconds at 1× since it got there (`StepDrawing.since`); `undefined` for one already on the map.
 * @returns Its dot's scale and opacity.
 */
export const popInAt = (seconds: number | undefined): Pick<StationLook, 'scale' | 'opacity'> => {
  const age = seconds === undefined ? 1 : Math.max(0, seconds) / POP_IN_SECONDS;
  return { scale: age >= 1 ? 1 : Math.max(0, easeOutBack(age)), opacity: clamp(age * 3, 0, 1) };
};

/**
 * A station's ring some time after the step playing got to it, over `PULSE_SECONDS`: a new or renamed
 * one's expanding and fading once; a closing one's, or one going out of service, closing in on it.
 *
 * @param seconds - Seconds at 1× since the step got to it (`StepDrawing.since`).
 * @param closing - It goes, for good or for a spell.
 * @returns The ring's look; `null` before it starts and once it is over.
 */
export const ringAt = (seconds: number, closing: boolean): PulseLook | null => {
  const age = seconds / PULSE_SECONDS;
  if (age < 0 || age >= 1) return null;
  return { radius: 1 + (closing ? 1 - age : age) * PULSE_GROWTH, opacity: 1 - age };
};
