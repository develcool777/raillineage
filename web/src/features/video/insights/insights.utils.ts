import { formatNumber, formatShare, shareNumberOf } from '@raillineage/core/counts.utils';
import { growthSeries } from '@raillineage/core/growth.utils';
import { lineNamesSaid } from '@raillineage/core/lines.utils';
import { easedOut, fadedIn } from '@raillineage/core/motion.utils';
import { namesLed } from '@raillineage/core/names.utils';
import type { Count } from '@raillineage/core/reels.types';
import { countOf } from '@raillineage/core/reels.utils';
import { formatKm, formatWalk } from '@raillineage/core/sizes.utils';
import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { CoverageInfo } from '@raillineage/engine/facts.types';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import { INSIGHTS_DRAW_MS, INSIGHTS_LINES, INSIGHTS_PLACES, INSIGHTS_STAGGER_MS, INSIGHTS_START_MS } from '~/features/video/insights/insights.constants';
import type { InsightsPanel, PanelMotion, PlanFigure, PlanGain, VideoInsights } from '~/features/video/insights/insights.types';
import { FADE_MS, VIDEO_NAME_LEAD } from '~/features/video/video.constants';
import type { VideoScene } from '~/features/video/video.types';
import type { Narration } from '~/features/video/voice/voice.types';
import { spokenSpanOf } from '~/features/video/voice/voice.utils';

/**
 * A network's numbers for the panels, each asked of it: its size, lines and coverage where it rests,
 * and its history, which a network never built has none of. A panel's chart takes them as they are:
 * made once here, each frame gives it the same ones, and it is not drawn again.
 *
 * @param facts - The network.
 * @param boundary - The city's outline; `null` for none.
 * @returns The numbers.
 */
export const videoInsightsOf = (facts: NetworkFacts, boundary: CityBoundary | null): VideoInsights => {
  const rest = facts.playheads.rest();
  const end = facts.asOf(rest);
  const growth = facts.growth();
  const measure = boundary && facts.coverage(boundary);
  return {
    stats: end.stats(),
    stationYears: growth ? growthSeries(growth.years, 'stations') : [],
    decades: growth?.decades ?? [],
    busiest: growth?.busiest ?? null,
    lines: end.records(INSIGHTS_LINES).longest.map(line => namesLed(lineNamesSaid(line), VIDEO_NAME_LEAD)),
    coverage: measure && { info: measure.info(rest.cursor, COVERAGE_DEFAULT_METRES), years: growth ? measure.history(COVERAGE_DEFAULT_METRES) : [] },
  };
};

/**
 * What coverage measures, in words.
 *
 * @param info - The coverage.
 * @returns "Kyiv within 800 m of a station".
 */
export const coverageTitleOf = (info: CoverageInfo): string => `${info.name} within ${formatWalk(info.metres)} of a station`;

/**
 * The lines panel's title: it says longest only where it leaves some out.
 *
 * @param insights - The network's numbers.
 * @returns What the panel is called.
 */
export const linesTitleOf = ({ lines, stats }: Pick<VideoInsights, 'lines' | 'stats'>): string => (lines.length < stats.lines ? 'Longest lines' : 'Lines');

/**
 * What a plan changes, each thing asked of its network as the plan is laid on it (`Playheads.laid`, what
 * its card counts from) and once it is built: its lines, stations and track, and how much of the city it
 * reaches, as its map shades them (`coverageShownIn`). What it leaves as it is goes unsaid.
 *
 * @param planned - The network with the plan laid on it.
 * @param boundary - The city's outline; `null` for none, which leaves out what it reaches.
 * @returns What it changes.
 */
export const planGainOf = (planned: NetworkFacts, boundary: CityBoundary | null): PlanGain[] => {
  const laid = planned.playheads.laid();
  const rest = planned.playheads.rest();
  const before = planned.asOf(laid).stats();
  const after = planned.asOf(rest).stats();
  const km = Math.round(before.km);
  const gains: PlanGain[] = [
    { label: 'Lines', before: formatNumber(before.lines), from: before.lines, to: after.lines, decimals: 0, unit: '' },
    { label: 'Stations', before: formatNumber(before.stations), from: before.stations, to: after.stations, decimals: 0, unit: '' },
    { label: 'Track', before: formatKm(km), from: km, to: Math.round(after.km), decimals: 0, unit: ' km' },
  ];
  if (boundary) {
    const measure = planned.coverage(boundary);
    const reached = measure.info(laid.cursor, COVERAGE_DEFAULT_METRES);
    const { value, decimals } = shareNumberOf(measure.info(rest.cursor, COVERAGE_DEFAULT_METRES).share);
    gains.push({
      label: coverageTitleOf(reached),
      before: formatShare(reached.share),
      // From the share before as the card writes it, a whole number of the reels' units, so it rests on a digit, never between two.
      from: Math.round(reached.share * 100 * 10 ** decimals),
      to: value,
      decimals,
      unit: '%',
    });
  }
  return gains.filter(gain => gain.from !== gain.to);
};

/**
 * Where a plan's end card's figures are as they count, ms into its scene: rolling on from the network's
 * as the plan is laid on it, one after another as its closing is said, each over its share of the words,
 * from the first sentence's start to the last one's end, so the card lands as the voice does; with
 * nothing said, all together as it comes in.
 *
 * @param gains - What it changes, in the card's order (`planGainOf`).
 * @param counted - How long its numbers have counted, ms.
 * @param closing - What the video says over it.
 * @returns Each figure with its count, in the same order.
 */
export const planFiguresOf = (gains: readonly PlanGain[], counted: number, closing: Narration): PlanFigure[] => {
  const span = spokenSpanOf(closing);
  if (!span) return gains.map(gain => ({ gain, count: countOf(gain.from, gain.to, counted, INSIGHTS_DRAW_MS) }));
  const each = (span.toMs - span.fromMs) / gains.length;
  return gains.map((gain, place) => ({ gain, count: countOf(gain.from, gain.to, counted - span.fromMs - place * each, each) }));
};

/**
 * How far each panel has come at a moment: in from its edge one after another, a moment into its
 * scene; whole in a scene after it, which it stays in; out as the scene it is in ends, if the next has none.
 *
 * @param scene - The scene shown.
 * @param elapsed - How long it has shown, ms.
 * @param leavingAtMs - How long the scene shows, ms (`sceneMsOf`), if the panels go with it; `null` if they stay.
 * @returns Each panel's motion.
 */
export const insightsMotionOf = (scene: VideoScene, elapsed: number, leavingAtMs: number | null): Record<InsightsPanel, PanelMotion> => {
  const since = scene === 'insights' ? elapsed - INSIGHTS_START_MS : Infinity;
  const staying = leavingAtMs === null ? 1 : fadedIn(leavingAtMs - elapsed, FADE_MS);
  const motionAt = (place: number): PanelMotion => {
    const own = since - place * INSIGHTS_STAGGER_MS;
    const counted = own - FADE_MS / 2;
    return { shown: Math.min(easedOut(fadedIn(own, FADE_MS)), staying), drawn: easedOut(fadedIn(counted, INSIGHTS_DRAW_MS)), counted };
  };
  return {
    growth: motionAt(INSIGHTS_PLACES.growth),
    lines: motionAt(INSIGHTS_PLACES.lines),
    decades: motionAt(INSIGHTS_PLACES.decades),
    coverage: motionAt(INSIGHTS_PLACES.coverage),
  };
};

/**
 * A panel's number counting up from nothing, along with its chart.
 *
 * @param value - What it comes to.
 * @param motion - How far its panel has come.
 * @returns The count.
 */
export const countUp = (value: number, { counted }: PanelMotion): Count => countOf(0, value, counted, INSIGHTS_DRAW_MS);

/**
 * Each value as a share of the largest, for bars side by side.
 *
 * @param values - The values.
 * @returns Each one's share, 0 to 1; all 0 where none is above 0.
 */
export const sharesOf = (values: number[]): number[] => {
  const largest = Math.max(...values);
  return values.map(value => (largest > 0 ? value / largest : 0));
};
