import type { SegmentTrack } from '@raillineage/engine/geometry.types';
import type { LineIdentity } from '@raillineage/engine/scene.types';
import type { LineId } from '@raillineage/parser/network.types';
import { channelsOf } from '@raillineage/utils/color.utils';
import { required } from '@raillineage/utils/required.utils';
import type { ExpressionSpecification } from 'maplibre-gl';
import { UNFOCUSED_OPACITY } from './ids.constants';
import { CITY_ZOOM, CLOSE_GROWTH, CLOSE_ZOOM, SIDE_BY_SIDE_PX, STREET_ZOOM } from './style.constants';
import type { LineColors, RenderState, ResolvedLine, SideBySide } from './style.types';

/**
 * A value interpolated by zoom between zoom 10 (the whole city) and zoom 14 (a neighbourhood), and on
 * to `CLOSE_GROWTH` times that at zoom 16, among the buildings (`CLOSE_ZOOM`).
 *
 * @param atCityZoom - The value at zoom 10.
 * @param atStreetZoom - The value at zoom 14.
 * @returns A MapLibre expression.
 */
export const byZoom = (atCityZoom: number | ExpressionSpecification, atStreetZoom: number | ExpressionSpecification): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  CITY_ZOOM,
  atCityZoom,
  STREET_ZOOM,
  atStreetZoom,
  CLOSE_ZOOM,
  typeof atStreetZoom === 'number' ? atStreetZoom * CLOSE_GROWTH : ['*', atStreetZoom, CLOSE_GROWTH],
];

/**
 * What `byZoom` draws at a zoom, worked out here for what draws itself: held at its ends, as MapLibre holds it.
 *
 * @param values - The value at the city's zoom and the street's.
 * @param zoom - The zoom.
 * @returns The value.
 */
export const atZoom = ([atCityZoom, atStreetZoom]: readonly [number, number], zoom: number): number => {
  if (zoom > STREET_ZOOM) return atStreetZoom * (1 + (CLOSE_GROWTH - 1) * Math.min((zoom - STREET_ZOOM) / (CLOSE_ZOOM - STREET_ZOOM), 1));
  const fraction = Math.max((zoom - CITY_ZOOM) / (STREET_ZOOM - CITY_ZOOM), 0);
  return atCityZoom + (atStreetZoom - atCityZoom) * fraction;
};

/**
 * A line width that widens with the feature's `highlight` property: new track stands out until its
 * highlight fades. The fade is the layer's, the same for all of its track, set as a paint value each
 * frame, so the track's data is not sent again for it.
 *
 * @param atCityZoom - The normal width at zoom 10.
 * @param atStreetZoom - The normal width at zoom 14.
 * @param fade - How much of the highlight is left, 0..1.
 * @returns A MapLibre expression.
 */
export const highlightedWidth = (atCityZoom: number, atStreetZoom: number, fade = 1): ExpressionSpecification =>
  byZoom(['+', atCityZoom, ['*', ['get', 'highlight'], atCityZoom * 0.8 * fade]], ['+', atStreetZoom, ['*', ['get', 'highlight'], atStreetZoom * 0.6 * fade]]);

/**
 * An opacity that rises with the feature's `highlight` property: how a plan's new track stands out,
 * its width, which its dashes are measured in, left as it is. The fade is the layer's, as for
 * `highlightedWidth`.
 *
 * @param opacity - The normal opacity.
 * @param fade - How much of the highlight is left, 0..1.
 * @returns A MapLibre expression: full opacity at full highlight.
 */
export const highlightedOpacity = (opacity: number, fade = 1): ExpressionSpecification => ['+', opacity, ['*', ['get', 'highlight'], (1 - opacity) * fade]];

/**
 * The offset that puts lines on shared track side by side: the feature's `offset` slot, about one line width apart.
 *
 * @returns A MapLibre expression.
 */
export const sideBySideOffset = (): ExpressionSpecification =>
  byZoom(['*', ['get', 'offset'], SIDE_BY_SIDE_PX[0]], ['*', ['get', 'offset'], SIDE_BY_SIDE_PX[1]]);

/**
 * A colour part way between two colours.
 *
 * @param from - `#rrggbb` at fraction 0.
 * @param to - `#rrggbb` at fraction 1.
 * @param fraction - How far, 0..1.
 * @returns The blended `#rrggbb`.
 */
const mixColors = (from: string, to: string, fraction: number): string => {
  const fromChannels = channelsOf(from);
  const toChannels = channelsOf(to);
  return `#${fromChannels
    .map((value, channel) =>
      Math.round(value + ((toChannels[channel] ?? value) - value) * fraction)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

/**
 * Who a line is in this frame, as the scene at its moment says (`Scene.identities`): the one rule for
 * what it is drawn as, which its features and the lines in focus both go by.
 *
 * @param state - The frame's render state.
 * @param line - The line id.
 * @returns Its identity, the line it was before while it changes.
 */
const identityIn = (state: RenderState, line: LineId): LineIdentity =>
  required(state.scene({ cursor: state.cursor, stepping: state.base.stepping }).identities.get(line), `line ${line}`);

/**
 * Lines as this frame draws them: one drawn as another is that line, and two drawn as one are one.
 *
 * @param state - The frame's render state.
 * @param lines - The line ids.
 * @returns The ids their features carry.
 */
export const linesAsDrawn = (state: RenderState, lines: readonly LineId[]): LineId[] => [...new Set(lines.map(line => identityIn(state, line).id))];

/**
 * The colour a line is drawn in this frame, as who it is: its own, in the theme; blending from the
 * line it was drawn as while it is drawn as its own.
 *
 * @param state - The frame's render state.
 * @param identity - Who the line is.
 * @returns The colour.
 */
const colorAsDrawn = (state: RenderState, identity: LineIdentity): string =>
  identity.previousId ? mixColors(state.baseColor(identity.previousId), state.baseColor(identity.id), state.base.blend ?? 1) : state.baseColor(identity.id);

/**
 * The colours lines are drawn in this frame (`colorAsDrawn`), each line's worked out once: a scene
 * names a line by the same identity on every piece of it, track and stations.
 *
 * @param state - The frame's render state.
 * @returns A line's colour, by who it is.
 */
export const colorsAsDrawn = (state: RenderState): LineColors => {
  const colors = new Map<LineIdentity, string>();
  return identity => {
    const known = colors.get(identity);
    if (known !== undefined) return known;
    const color = colorAsDrawn(state, identity);
    colors.set(identity, color);
    return color;
  };
};

/**
 * What a line is drawn as in this frame, and in which colour (blending while its identity changes).
 *
 * @param state - The frame's render state.
 * @param line - The line id.
 * @returns The line as drawn.
 */
export const resolveLine = (state: RenderState, line: LineId): ResolvedLine => {
  const identity = identityIn(state, line);
  return { id: identity.id, color: colorAsDrawn(state, identity) };
};

/**
 * Where a line sits across shared track, for a line drawn in the segment's stored A→B order: 0 alone,
 * ±0.5 for two lines, -1/0/+1 for three… Signed by the segment's direction of travel, so a line keeps
 * to the same side of the corridor from one segment to the next.
 *
 * @param sideBySide - The lines on each segment.
 * @param segment - The segment.
 * @param lineId - The (effective) line.
 * @returns The offset slot.
 */
export const offsetFor = (sideBySide: SideBySide, segment: Pick<SegmentTrack, 'id' | 'travel'>, lineId: LineId): number => {
  const lines = sideBySide.get(segment.id);
  return lines ? (lines.indexOf(lineId) - (lines.length - 1) / 2) * segment.travel : 0;
};

/**
 * How opaque what belongs to a line shows, given how opaque it is in focus: as it is with every line
 * in focus; else, by each feature's line, faded for those out of it.
 *
 * @param focused - The lines in focus; `null` for every line.
 * @param full - Its opacity in focus.
 * @returns A constant, or an expression on each feature's `line`.
 */
export const focusedOpacity = (focused: readonly LineId[] | null, full: number): number | ExpressionSpecification => {
  if (focused === null) return full;
  return ['case', ['in', ['get', 'line'], ['literal', focused]], full, full * UNFOCUSED_OPACITY];
};

/**
 * How opaque a spell's marks show: as their line is in focus, and those of the spell the step playing
 * starts or ends (`stepping`) as strongly as it says.
 *
 * @param focused - The lines in focus; `null` for every line.
 * @param shown - How strongly the step's own show, 0..1.
 * @returns An expression on each feature's `line` and `stepping`.
 */
export const marksOpacity = (focused: readonly LineId[] | null, shown: number): ExpressionSpecification => [
  '*',
  focusedOpacity(focused, 1),
  ['case', ['get', 'stepping'], shown, 1],
];
