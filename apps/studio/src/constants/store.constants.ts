/**
 * The `defineStore` id of every Pinia store, collected so two stores cannot share one: Pinia takes an
 * id for the store itself, and two `defineStore` calls with one return the same store, their state
 * merged. Each is a store's, made with it from here, and no two are alike (`house/store-ids`).
 */
export const STORE_IDS = {
  CITY: 'city',
  PICTURE: 'picture',
  VIDEO: 'video',
  VIDEO_RECORD: 'videoRecord',
  VIDEO_THUMBNAIL: 'videoThumbnail',
} as const;
