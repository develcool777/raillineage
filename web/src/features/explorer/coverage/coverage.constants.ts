import { formatWalk } from '@raillineage/core/sizes.utils';
import { COVERAGE_DISTANCES } from '@raillineage/engine/coverage.constants';

/** The distances coverage may count within, as the Coverage section's switch offers them. */
export const COVERAGE_DISTANCE_ITEMS = COVERAGE_DISTANCES.map(metres => ({ label: formatWalk(metres), value: metres }));
