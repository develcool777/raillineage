import { namedChangeOf } from '@raillineage/core/changes.utils';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { LineDetails } from '@raillineage/engine/facts.types';
import type { FactsAt } from '@raillineage/engine/moment.service';
import type { Network } from '@raillineage/parser/network.types';
import type { CityStory } from '@raillineage/parser/story.types';
import type { CityOverview, OverviewLine } from '~/features/overview/overview.types';
import { changesByDecade } from '~/utils/changes.utils';
import { PAGE_NAME_LEAD } from '~/utils/stationNames.constants';
import { namedStation, stationNamerOf } from '~/utils/stationNames.utils';

// What the build's server works out (`server/api/overviews/`), apart from the page's own helpers
// (`overview.utils.ts`): it asks the network alone, as a server knows no browser.

/**
 * One line as it runs on the network described.
 *
 * @param described - The network at the moment described.
 * @param line - The line then.
 * @returns Its stops, track and runs, its stops named, and the lines to change for at them.
 */
const overviewLineOf = (described: FactsAt, line: LineDetails): OverviewLine => {
  const { id, name, otherNames, networkName, color, opened, stations, km, branches, interchanges } = line;
  const names = stationNamerOf(described, PAGE_NAME_LEAD);
  return {
    id,
    name,
    otherNames,
    networkName,
    color,
    opened,
    stations,
    km,
    runs: branches.map(run => run.map(station => namedStation(names, station))),
    interchanges,
  };
};

/**
 * A city's overview: its network as the explorer opens on it (`NetworkFacts.planToOpen`), as built
 * today, or one never built with its first plan whole; its lines, its history and its plans.
 *
 * @param city - The city's id.
 * @param network - Its network, as stored.
 * @param story - Its story, or `null` where it has none.
 * @returns The overview.
 */
export const cityOverviewOf = (city: string, network: Network, story: CityStory | null): CityOverview => {
  const plan = NetworkFacts.planToOpen(network, undefined);
  const facts = NetworkFacts.create(network, { ...(plan && { plan }) });
  const described = facts.built();
  const changes = facts.changes().map(change => namedChangeOf(facts, change, PAGE_NAME_LEAD));
  const opening = facts.opening();
  return {
    city,
    opening: opening && namedChangeOf(facts, opening, PAGE_NAME_LEAD),
    stats: described.stats(),
    lines: facts
      .lines()
      .map(line => described.line(line.id))
      .filter(line => line.status.kind === 'open')
      .map(line => overviewLineOf(described, line)),
    growth: facts.hasHistory() ? facts.growth() : null,
    history: changesByDecade(changes.filter(change => change.time !== null)),
    plans: facts.plans(),
    story,
  };
};
