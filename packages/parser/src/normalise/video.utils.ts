import type { PlanId } from '../format/network.types';
import type { Project } from '../format/project.types';
import type { CityVideo } from '../format/video.types';

/**
 * A video's project as everything past the parser reads it (`CityVideo`): every part it leaves out given its
 * default, no words said and none of the thumbnail's given. Whatever reads a project reads it so, once it is
 * checked (`parseProject`).
 *
 * @param project - The project, as written: its shape sound.
 * @param id - Its id: its file's name.
 * @param plan - The plan it plays, as its city's: the one it names, checked; `null` for none.
 * @returns The video.
 */
export const videoOf = (project: Project, id: string, plan: PlanId | null): CityVideo => ({
  id,
  plan,
  narration: project.narration ?? [],
  closing: project.closing ?? [],
  thumbnail: { title: project.thumbnail?.title ?? null, year: project.thumbnail?.year ?? null, hook: project.thumbnail?.hook ?? null },
});
