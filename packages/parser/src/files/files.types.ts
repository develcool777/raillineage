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

/** A city's pictures, drawn from its network: the landing's, dark and light, and its social card. */
export type CityPicture = 'dark' | 'light' | 'social';

/** Each file a city keeps, by what it holds: its network, its outline, its story, its pictures. */
export type CityFile = 'network' | 'boundary' | 'story' | CityPicture;
