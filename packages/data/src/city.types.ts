/** How a feature says what it did: the command gives it, as a feature knows nothing of the console. */
export type Report = (line: string) => void;
