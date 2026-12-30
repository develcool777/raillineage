import { counted } from '@raillineage/core/counts.utils';
import { formatDay } from '@raillineage/core/dates.utils';
import { planStatusSaid } from '@raillineage/core/plans.utils';
import { formatKm, formatPlanFacts } from '@raillineage/core/sizes.utils';
import { lineColor } from '@raillineage/core/theme.utils';
import type { LineDetails, Names, PlanInfo, StationInfo } from '@raillineage/engine/facts.types';
import { yearOf } from '@raillineage/utils/date.utils';
import { SECTIONS } from '~/features/explorer/explorer.constants';
import type { Section, SectionEntry } from '~/features/explorer/explorer.types';
import type { MarksInput, PanelTopContent, PlanLegend, PlanSummary, SectionTopInput } from '~/features/explorer/panel/panel.types';

/**
 * The top of a station's view: its names; under them, the year its first line called there; its
 * lines' colours.
 *
 * @param station - The station, on the date shown.
 * @param names - Its names as shown.
 * @param backLabel - What the view was opened over.
 * @returns The panel's top.
 */
export const stationTop = (station: StationInfo, names: Names, backLabel: string): PanelTopContent => ({
  title: names,
  context: station.opened === null ? 'planned' : `opened ${yearOf(station.opened)}`,
  dots: station.lines.map(line => lineColor(line.color)),
  backLabel,
});

/**
 * The top of a line's view: its names; under them, the year it opened and, while open on the date
 * shown (`LineDetails.status`), its size then.
 *
 * @param line - The line, on the date shown.
 * @param backLabel - What the view was opened over.
 * @returns The panel's top.
 */
export const lineTop = (line: LineDetails, backLabel: string): PanelTopContent => {
  const opened = line.opened === null ? 'planned' : `opened ${yearOf(line.opened)}`;
  const size = line.status.kind === 'open' ? ` · ${counted(line.stations, 'station')} · ${formatKm(line.km)}` : '';
  return { title: { name: line.name, otherNames: line.otherNames }, context: `${opened}${size}`, dots: [lineColor(line.color)], backLabel };
};

/**
 * A section's name as a title: it has no other.
 *
 * @param label - The section's name.
 * @returns The title.
 */
const sectionTitle = (label: string): Names => ({ name: label, otherNames: [] });

/**
 * The top of the Lines list: its name and how many lines, and how many of them are hidden.
 *
 * @param input - The section, and what its counts are read from.
 * @returns The panel's top.
 */
const linesTop = (input: SectionTopInput): PanelTopContent => {
  const count = counted(input.lines.length, 'line');
  return { title: sectionTitle(input.label), context: input.hidden > 0 ? `${count} · ${input.hidden} hidden` : count };
};

/**
 * The top of the Changes list: while it plays, what is playing and the change it is at; else its
 * name, how many changes and the year the network opened.
 *
 * @param input - The section, and what its counts are read from.
 * @returns The panel's top.
 */
const changesTop = (input: SectionTopInput): PanelTopContent => {
  const { playing, time, changes, opened, currentChange } = input;
  const playingTitle = input.hasPlan ? 'Playing the plan' : 'Playing history';
  const title = sectionTitle(playing ? playingTitle : input.label);
  if (playing && currentChange !== null && time)
    return { title, context: `${currentChange + 1} of ${changes.length} · ${time.inPlan ? 'Plan' : formatDay(time.time)}` };
  const count = counted(changes.length, 'change');
  return { title, context: opened === null ? count : `${count} since ${yearOf(opened)}` };
};

/**
 * The top of a section's own list: its name (Changes says what is playing while it plays) and its counts.
 *
 * @param input - The section, and what its counts are read from.
 * @returns The panel's top.
 */
export const sectionTop = (input: SectionTopInput): PanelTopContent => {
  const { section } = input;
  if (section === 'lines') return linesTop(input);
  if (section === 'stations') return { title: sectionTitle(input.label), context: `${counted(input.stationCount, 'station')} on the map` };
  if (section === 'changes') return changesTop(input);
  if (section === 'route') return { title: sectionTitle(input.label), context: 'Between any two stations, on the date shown' };
  if (section === 'insights') return { title: sectionTitle(input.label), context: 'How the network grew, and its records' };
  if (section === 'reach') return { title: sectionTitle(input.label), context: 'How far you get from a station' };
  if (section === 'coverage') return { title: sectionTitle(input.label), context: 'How much of the city is near a station' };
  return { title: sectionTitle(input.label), context: `${counted(input.planCount, 'plan')} drawn up` };
};

/**
 * The rail's sections: Plans only for a city with plans.
 *
 * @param planCount - How many plans the city has.
 * @returns The sections, in the rail's order.
 */
export const sectionsOf = (planCount: number): SectionEntry[] => SECTIONS.filter(entry => entry.id !== 'plans' || planCount > 0);

/**
 * A section's name, as the rail shows it.
 *
 * @param section - The section.
 * @returns Its name.
 */
export const sectionLabelOf = (section: Section): string => SECTIONS.find(entry => entry.id === section)?.label ?? 'Lines';

/**
 * A dot on each section whose choice is in force while another is open: a plan shown, a route's ends
 * both set, a reach's start set; each says what is set.
 *
 * @param input - Whether a plan is shown, the route's ends, the reach's start.
 * @returns What each marked section's dot says, by section.
 */
export const marksOf = (input: MarksInput): Partial<Record<Section, string>> => {
  const marks: Partial<Record<Section, string>> = {};
  if (input.planShown) marks.plans = 'A plan is shown';
  const { from, to } = input.routeEnds;
  if (from && to) marks.route = `A route from ${from.name} to ${to.name} is set`;
  if (input.reachFrom) marks.reach = `How far one gets from ${input.reachFrom.name} is set`;
  return marks;
};

/**
 * The plan shown, for the time control: its name, what became of it and what it adds.
 *
 * @param plan - The plan, if one is shown.
 * @returns What the time control says of it, or nothing for none.
 */
export const planSummaryOf = (plan: PlanInfo | undefined): PlanSummary | undefined =>
  plan ? { name: plan.name, status: planStatusSaid(plan.status), facts: formatPlanFacts(plan.facts) } : undefined;

/**
 * The legend for a plan's dashed track, while the map shows the plan and is not playing: the plan's
 * name and its first line's colour (the page's text colour for a plan of no lines).
 *
 * @param plan - The plan, if one is shown.
 * @param showsPlan - The map shows the plan, paused.
 * @returns The legend, or `null` for none.
 */
export const planLegendOf = (plan: PlanInfo | undefined, showsPlan: boolean): PlanLegend | null => {
  if (!plan || !showsPlan) return null;
  const firstLine = plan.facts.lines[0];
  return { name: plan.name, color: firstLine ? lineColor(firstLine.color) : 'var(--ui-text-highlighted)' };
};
