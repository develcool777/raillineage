import { required } from '@raillineage/utils/required.utils';
import type { StationStops } from './stops.service.ts';
import type { DayChanges, StepDraft } from './timeline.types';
import { byStation } from './timeline.utils.ts';

/** Appends a step to the timeline, numbering it; returns its index. */
type AddStep = (draft: StepDraft) => number;

/**
 * One step per station opening on existing track for the first time, covering all its lines.
 *
 * @param add - Appends a step to the timeline, numbering it.
 * @param stops - When each line calls at each station, marked as the steps are made.
 * @param time - The date.
 * @param infills - That day's infill openings.
 */
export const addInfillSteps = (add: AddStep, stops: StationStops, time: number, infills: DayChanges['infills']): void => {
  for (const [station, changes] of byStation(infills)) {
    const lines = changes.map(change => change.line);
    const step = add({ kind: 'infill', time, station, lines });
    for (const line of lines) stops.stopOf(station, line).opens = step;
  }
};

/**
 * One step per station opening again on existing track after a spell closed, covering all its lines:
 * each line's spell, the last closed, in date order, ends with it.
 *
 * @param add - Appends a step to the timeline, numbering it.
 * @param stops - When each line calls at each station, marked as the steps are made.
 * @param time - The date.
 * @param resumes - That day's station reopenings.
 */
export const addStationResumeSteps = (add: AddStep, stops: StationStops, time: number, resumes: DayChanges['stationResumes']): void => {
  for (const [station, changes] of byStation(resumes)) {
    const lines = changes.map(change => change.line);
    const since = Math.min(...changes.map(change => change.since));
    const step = add({ kind: 'stationResume', time, station, lines, since, brief: false });
    for (const line of lines) required(stops.stopOf(station, line).spells.at(-1), `${station}'s spell closed on ${line}`).reopens = step;
  }
};

/**
 * One step per station that lines stop calling at for good, covering all those lines.
 *
 * @param add - Appends a step to the timeline, numbering it.
 * @param stops - When each line calls at each station, marked as the steps are made.
 * @param time - The date.
 * @param closes - That day's station closures.
 */
const addStationCloseSteps = (add: AddStep, stops: StationStops, time: number, closes: DayChanges['stationCloses']): void => {
  for (const [station, changes] of byStation(closes)) {
    const lines = changes.map(change => change.line);
    const step = add({ kind: 'stationClose', time, station, lines });
    for (const line of lines) stops.stopOf(station, line).closes = step;
  }
};

/**
 * One step per station that lines stop calling at for a spell, covering all those lines: each line's
 * spell starts with it, its end known once its reopening is made.
 *
 * @param add - Appends a step to the timeline, numbering it.
 * @param stops - When each line calls at each station, marked as the steps are made.
 * @param time - The date.
 * @param suspends - That day's station suspensions.
 */
const addStationSuspendSteps = (add: AddStep, stops: StationStops, time: number, suspends: DayChanges['stationSuspends']): void => {
  for (const [station, changes] of byStation(suspends)) {
    const lines = changes.map(change => change.line);
    const until = Math.max(...changes.map(change => change.until));
    const step = add({ kind: 'stationSuspend', time, station, lines, until, brief: false });
    for (const line of lines) stops.stopOf(station, line).spells.push({ closes: step, reopens: Infinity });
  }
};

/**
 * A day's steps for its stations on existing track: those opening, for the first time and again after
 * a spell, then those closing, for good and for a spell; a step per station, covering all its lines.
 *
 * @param add - Appends a step to the timeline, numbering it.
 * @param stops - When each line calls at each station, marked as the steps are made.
 * @param time - The date.
 * @param day - That day's changes.
 */
export const addStationSteps = (add: AddStep, stops: StationStops, time: number, day: DayChanges): void => {
  addInfillSteps(add, stops, time, day.infills);
  addStationResumeSteps(add, stops, time, day.stationResumes);
  // A station closes on its line while the line runs there: before the day's track closes under it.
  addStationCloseSteps(add, stops, time, day.stationCloses);
  addStationSuspendSteps(add, stops, time, day.stationSuspends);
};
