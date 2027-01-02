/** Where a city's files are among the data: its country's folder, and its own in it. */
export type CityFolder = {
  /** Its country's folder: the country's English name, lower case, hyphenated (`south-testland`). */
  country: string;
  /** Its own folder: the city's id, which each of its files is named after (`north-town`). */
  id: string;
};

/** A city kept on disk: its folder, and the folder the data is kept in. */
export type StoredCity = CityFolder & {
  /** The data's folder: `DATA_FOLDER`, or a test's own. */
  root: string;
};

/** A city's pictures on the landing page, one a theme: its card shows the one in the page's. */
export type LandingPicture = 'dark' | 'light';

/** A city's pictures, drawn from its network: the landing's, dark and light, and its social card. */
export type CityPicture = LandingPicture | 'social';

/** A picture's size, CSS pixels: the room the site lays it out in, drawn at `PICTURE_SCALE`. */
export type PictureSize = { width: number; height: number };

/** The format a picture's file is in. */
export type PictureFormat = 'webp' | 'jpeg';

/** One of a city's pictures as it is kept: its size, and its file's format (`CITY_PICTURES`). */
export type KeptPicture = { size: PictureSize; format: PictureFormat };

/** Each file a city keeps, by what it holds: its network, its outline, its story, its pictures. */
export type CityFile = 'network' | 'boundary' | 'story' | CityPicture;
