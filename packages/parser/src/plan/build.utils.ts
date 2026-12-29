import { cumulativeDistances } from '@raillineage/utils/geometry.utils';
import { required } from '@raillineage/utils/required.utils';
import type { City } from '../format/city.types';
import type { PlanId } from '../format/network.types';
import type { BuiltPlan } from './build.types';
import { PlanBuilder } from './builder.service.ts';

/**
 * Builds one of a city's plans on it, section by section.
 *
 * @param city - The city; its plan's ids must resolve (the parser checks).
 * @param planId - One of its plans; an unknown one builds nothing.
 * @returns The city as the plan needs it, and what each section opens.
 */
export const buildPlan = (city: City, planId: PlanId): BuiltPlan => {
  const today: City = { ...city, plans: {} };
  const plan = city.plans[planId];
  if (!plan) return { city: today, sections: [], laidKm: 0 };
  const works = new PlanBuilder(
    {
      ...today,
      lines: { ...today.lines, ...plan.lines },
      stations: { ...today.stations, ...plan.stations },
      segments: [...today.segments],
      transfers: [...today.transfers, ...plan.transfers],
    },
    plan.track,
  );
  for (const section of plan.sections) works.build(section);
  works.curve();
  const position = new Map(works.city.segments.map((segment, index) => [segment, index]));
  let laidKm = 0;
  for (const { coordinates } of works.laid) laidKm += cumulativeDistances(coordinates).at(-1) ?? 0;
  return {
    city: works.city,
    laidKm,
    sections: works.sections.map(section => ({
      line: section.line,
      infills: section.infills,
      segments: section.segments.map(segment => required(position.get(segment), "a section's segment among the city's")),
    })),
  };
};
