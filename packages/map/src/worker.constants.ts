/// <reference types="vite/client" />
import maplibreWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/**
 * Where MapLibre's worker script is served in a Vite app, both apps' bundler: Vite moves MapLibre
 * as it bundles it, which breaks the path MapLibre works out for its worker itself, so the map gives
 * the URL Vite serves the file at (`TransitMapOptions.workerUrl`, which core's map composable passes).
 * A module of its own, so only a Vite build loads it.
 */
export const WORKER_URL: string = maplibreWorker;
