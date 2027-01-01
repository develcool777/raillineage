import { z } from 'zod';
import type { LineId, NetworkId, PlanId, SegmentId, StationId } from '../format/network.types';

/** A date, `YYYY-MM-DD`. */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
/** A point: its longitude, then its latitude. */
export const lngLat = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
/** A colour, `#rrggbb`. */
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb');
/** A station's id: what the file names a station by. The references between parts are checked after (`checkNetwork`). */
const stationId = z.string().transform(id => id as StationId);
/** A line's id: what the file names a line by. */
const lineId = z.string().transform(id => id as LineId);
/** A network's id: what the file names a network by. */
const networkId = z.string().transform(id => id as NetworkId);
/** A plan's id: what the file names a plan by. */
const planId = z.string().transform(id => id as PlanId);
/** A segment's own id: lower-case words joined by hyphens, so never one its stations make (`segmentIdOf`). Where it may be given is checked after (`checkSegmentIds`). */
const segmentId = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'expected lower-case words joined by hyphens')
  .transform(id => id as SegmentId);
/** A BCP 47 language code: `uk`, `pt-BR`. */
const LANGUAGE_CODE = /^[a-z]{2,3}(-[A-Z][A-Za-z0-9]{1,7})?$/;

/** Names by language code. The keys are checked here: zod reports a record's bad key only as "Invalid key in record". */
const names = z.record(z.string(), z.string().min(1)).superRefine((byLanguage, context) => {
  for (const code of Object.keys(byLanguage))
    if (!LANGUAGE_CODE.test(code)) context.addIssue({ code: 'custom', message: `expected a language code: uk, pt-BR, not ${code}` });
});

/** A line: its names, its network, its mode and colours, and what it was drawn as for a while. */
const lineSchema = z.strictObject({
  name: z.string().min(1),
  fullName: z.string().min(1).exactOptional(),
  names: names.exactOptional(),
  network: networkId,
  mode: z.enum(['metro', 'light-metro', 'tram', 'suburban-rail', 'rail', 'cable']),
  color,
  darkColor: color.exactOptional(),
  aliases: z.array(z.strictObject({ until: isoDate, as: lineId, text: z.string() })).exactOptional(),
  pseudo: z.boolean().exactOptional(),
  way: z.enum(['clockwise', 'anticlockwise']).exactOptional(),
});

/** A spell a station or a stretch of track is closed for, to reopen after: on a day, or on none yet dated. */
const suspension = z.strictObject({ from: isoDate, until: isoDate.exactOptional() });

/** A station: its names, where it stands, and how each line's calls there changed. */
const stationSchema = z.strictObject({
  name: z.string().min(1),
  names: names.exactOptional(),
  coordinate: lngLat,
  infill: z.record(lineId, isoDate).exactOptional(),
  closed: z.record(lineId, isoDate).exactOptional(),
  suspended: z.record(lineId, z.array(suspension)).exactOptional(),
  reverses: z.array(lineId).exactOptional(),
  passes: z.array(lineId).exactOptional(),
  formerNames: z.array(z.strictObject({ name: z.string().min(1), names: names.exactOptional(), until: isoDate })).exactOptional(),
});

/** Track between two stations, and when each line ran on it. */
const segmentSchema = z.strictObject({
  id: segmentId.exactOptional(),
  stationA: stationId,
  stationB: stationId,
  coordinates: z.array(lngLat).min(2),
  lines: z.record(lineId, z.strictObject({ open: isoDate, close: isoDate.exactOptional(), suspended: z.array(suspension).exactOptional() })),
  tracks: z.array(z.array(lineId).min(1)).min(2).exactOptional(),
});

/** Two stations a change walks between. */
const transferSchema = z.strictObject({ stationA: stationId, stationB: stationId });

/** What a video says, sentence by sentence: at least one, none blank. */
const sentences = z.array(z.string().trim().min(1)).min(1);

/** A plan: its lines, stations and track of its own, and the sections it builds, in order. */
const planSchema = z.strictObject({
  name: z.string().min(1),
  names: names.exactOptional(),
  status: z.enum(['under-construction', 'planned', 'proposed', 'concept', 'abandoned']),
  description: z.string().min(1).exactOptional(),
  narration: sentences.exactOptional(),
  closing: sentences.exactOptional(),
  lines: z.record(lineId, lineSchema).exactOptional(),
  stations: z.record(stationId, stationSchema).exactOptional(),
  sections: z.array(z.strictObject({ line: lineId, stations: z.array(stationId).min(2) })),
  track: z.array(z.strictObject({ stationA: stationId, stationB: stationId, coordinates: z.array(lngLat).min(2) })).exactOptional(),
  transfers: z.array(transferSchema).exactOptional(),
});

/**
 * The network's shape, its references between parts unchecked. It is exactly `Network`, its test tying the
 * two so neither has a key the other lacks, and every part of it refuses a key it does not know: a
 * misspelt one fails rather than vanishing.
 */
export const networkShape = z.strictObject({
  meta: z.strictObject({ city: z.string(), country: z.string(), start: isoDate, built: isoDate, attribution: z.string() }),
  networks: z.record(
    networkId,
    z.strictObject({ name: z.string(), names: names.exactOptional(), hidden: z.boolean().exactOptional(), start: isoDate.exactOptional() }),
  ),
  lines: z.record(lineId, lineSchema),
  stations: z.record(stationId, stationSchema),
  segments: z.array(segmentSchema),
  transfers: z.array(transferSchema).exactOptional(),
  plans: z.record(planId, planSchema).exactOptional(),
  pronunciations: z.record(z.string().trim().min(1), z.string().trim().min(1)).exactOptional(),
});
