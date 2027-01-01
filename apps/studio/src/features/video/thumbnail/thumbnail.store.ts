import type { VideoPageState } from '@raillineage/core/videoPage.types';
import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { TransitMap } from '@raillineage/map/transitMap.service';
import type { TransitMapOptions } from '@raillineage/map/transitMap.types';
import type { ThumbnailWords } from '@raillineage/parser/video.types';
import { defineStore } from 'pinia';
import { computed, markRaw, ref, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';
import { NETWORK_AREA, THUMBNAIL_FACE } from '~/features/video/thumbnail/thumbnail.constants';
import type { ThumbnailOpening } from '~/features/video/thumbnail/thumbnail.types';
import { roomAround, wordsOf } from '~/features/video/thumbnail/thumbnail.utils';
import { VIDEO_MAP_TEXT } from '~/features/video/video.constants';
import type { VideoSize } from '~/features/video/video.types';
import { videoNamedOf } from '~/features/video/video.utils';

/**
 * A video's thumbnail: the city's whole network at rest, as the engine opens it (`NetworkFacts.planToOpen`), the
 * plan its video ends on built, or today's, or, for a network never built, its first plan; framed whole in the
 * picture's right side (`NETWORK_AREA`), clear of its words, its video's project's or the city's own
 * (`wordsOf`), on a bare basemap; and whether it can be drawn, its map ready and its words' type loaded. The
 * view makes the map with core's `useTransitMap`, which gives it `mapProps`, and calls these actions with what
 * the map says.
 */
export const useThumbnailStore = defineStore(STORE_IDS.VIDEO_THUMBNAIL, () => {
  // ---- State
  /** The network shown, once opened: its plan built, if it shows one. */
  const facts = shallowRef<NetworkFacts | null>(null);
  /** Its words, once opened; `null` for none, the map alone. */
  const words = shallowRef<ThumbnailWords | null>(null);
  /** The picture's size, once its frame is laid out. */
  const size = ref<VideoSize>({ width: 0, height: 0 });
  /** The map, while mounted. */
  const map = shallowRef<TransitMap | null>(null);
  /** The map is ready, the network framed in it. */
  const mapReady = ref(false);
  /** The words' type has loaded. */
  const typed = ref(false);

  // ---- Getters
  /** What the map shows, once opened: the network at rest, dark and flat, its stations unnamed, on a bare basemap, the room round it the picture's outside its area. */
  const mapProps = computed((): TransitMapOptions['props'] | null =>
    facts.value
      ? {
          facts: facts.value,
          text: VIDEO_MAP_TEXT,
          time: facts.value.playheads.rest(),
          theme: 'dark',
          viewMode: '2d',
          stationLabels: false,
          basemap: 'bare',
          padding: roomAround(NETWORK_AREA, size.value),
        }
      : null,
  );
  /** Where the thumbnail is, as its page tells the Chrome that draws it: a still, it plays nothing, ready once its map is and its words' type has loaded. */
  const pageState = computed((): VideoPageState => (mapReady.value && (words.value === null || typed.value) ? 'ready' : 'loading'));

  // ---- Actions
  /**
   * Loads the words' type, the thumbnail not ready until it has.
   *
   * @param fonts - The page's typefaces.
   * @throws {Error} For a type the page does not have, which its words would be drawn without.
   */
  const LOAD_TYPE = async (fonts: ThumbnailOpening['fonts']) => {
    const faces = await fonts.load(THUMBNAIL_FACE);
    if (faces.length === 0) throw new Error(`the page has no ${THUMBNAIL_FACE}: its words would be drawn in another type`);
    typed.value = true;
  };
  /**
   * Opens the thumbnail on a city's network, as its address asks: of the one of its videos it names
   * (`videoNamedOf`), or of none; with its words, or the map alone. Its words' type is loaded as it opens.
   *
   * @param opening - The network and its videos, what its address asks, the frame's size, and the page's type.
   */
  const OPEN = (opening: ThumbnailOpening) => {
    const video = videoNamedOf(opening.videos, opening.asked.video);
    const plan = NetworkFacts.planToOpen(opening.network, video?.plan);
    facts.value = markRaw(NetworkFacts.create(opening.network, plan === undefined ? {} : { plan }));
    words.value = opening.asked.words ? wordsOf(facts.value, video) : null;
    size.value = opening.size;
    map.value = null;
    mapReady.value = false;
    typed.value = false;
    if (words.value) void LOAD_TYPE(opening.fonts);
  };
  /**
   * Takes the map, once it is made.
   *
   * @param mounted - The map.
   */
  const ATTACH = (mounted: TransitMap) => {
    map.value = markRaw(mounted);
  };
  /** Lets the map go, as it is taken down. */
  const DETACH = () => {
    map.value = null;
    mapReady.value = false;
  };
  /** The map is ready: the network framed in it at once, whole, in the room its props keep round it. */
  const MAP_READY = () => {
    if (mapReady.value || !map.value) return;
    map.value.fitNetwork(0);
    mapReady.value = true;
  };

  return {
    // State
    facts,
    words,
    size,
    map,
    mapReady,
    typed,
    // Getters
    mapProps,
    pageState,
    // Actions
    LOAD_TYPE,
    OPEN,
    ATTACH,
    DETACH,
    MAP_READY,
  };
});
