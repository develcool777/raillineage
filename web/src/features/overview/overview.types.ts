import type { NamedChange } from '@raillineage/core/changes.types';
import type { LineColor, NamedLine, Names, NetworkGrowth, NetworkStats, PlanInfo } from '@raillineage/engine/facts.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { CityStory } from '@raillineage/parser/story.types';
import type { ChangeGroup } from '~/utils/changes.types';
import type { NamedStation } from '~/utils/stationNames.types';

/** One line on a city's overview, as it runs on the network described. */
export type OverviewLine = Names & {
  id: LineId;
  /** The brand it runs under. */
  networkName: string;
  color: LineColor;
  /** When it first opened as itself, as a timestamp; `null` for a line only a plan builds. */
  opened: number | null;
  /** Its stops. */
  stations: number;
  /** Its track, km. */
  km: number;
  /** Its stops in the order it runs, as runs of track: the longest first, then each branch, from the station it leaves. */
  runs: NamedStation[][];
  /** The other lines to be had at each of its stops, there or a transfer away (`LineDetails.interchanges`): those to change for. */
  interchanges: Partial<Record<StationId, NamedLine[]>>;
};

/**
 * A city's network on one page, for reading rather than exploring: worked out as the site is built,
 * from its facts, so the page is all there before any script runs. The network described is the one
 * the explorer opens on: as built today, or one never built with its first plan whole.
 */
export type CityOverview = {
  /** The city's id. */
  city: string;
  /** Its first opening: the day, and the stations it opened with; `null` for a network never built. */
  opening: NamedChange | null;
  /** Its stations, track and lines. */
  stats: NetworkStats;
  /** Its lines, in the network's order: those open on it. */
  lines: OverviewLine[];
  /** How it grew, year by year and by decade; `null` for a network never built. */
  growth: NetworkGrowth | null;
  /** Every dated change, under its decade. */
  history: ChangeGroup[];
  /** Every plan the city has, with what each would add. */
  plans: PlanInfo[];
  /** Why it is as it is, written by hand; `null` for a city with no story yet. */
  story: CityStory | null;
};

/** Where a link into the explorer goes, as `NuxtLink` takes it. */
export type MapLink = { path: string; query: Record<string, string> };

/** One section of an overview: its anchor, how its contents name it, and how it heads itself. */
export type OverviewContentsEntry = {
  /** The section's anchor. */
  id: string;
  /** Its name in the contents: "Lines". */
  label: string;
  /** How many it lists: "21 lines"; none for a chart. */
  count?: string;
  /** Its heading: "Its lines today". */
  title: string;
  /** What it holds, in a line under its heading; none for the opening, which has no heading of its own. */
  description?: string;
};
