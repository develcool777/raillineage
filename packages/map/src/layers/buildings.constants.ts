/** Where the default basemap keeps its buildings, with their heights (`render_height`, `render_min_height`). */
export const BASEMAP_BUILDINGS = { source: 'openmaptiles', sourceLayer: 'building' } as const;

/** The zoom the buildings start to rise from, flat below it. */
export const BUILDINGS_RISE_ZOOM = 13;

/** The zoom they stand at full height from. */
export const BUILDINGS_FULL_ZOOM = 15;

/**
 * Where the light on them comes from, fixed to the map, so walls keep their shade as the camera turns:
 * `[distance, degrees clockwise from north, degrees from overhead]`, from the south-southwest, high.
 */
export const BUILDINGS_LIGHT_POSITION: [number, number, number] = [1.5, 200, 35];

/** How solid they stand: a little see-through, so the streets behind show. */
export const BUILDINGS_OPACITY = 0.85;
