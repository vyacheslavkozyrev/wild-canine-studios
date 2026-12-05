import type { StudioSettingsDocument } from "@wcs/core";
import {
  createMemoryRepositories,
  launchDocuments,
  seedContent,
  type Repositories,
} from "@wcs/server";
import { setContentRepositories } from "../site/content";

// The web tests' content (F-07 AC-015): in-memory launch documents.
const now = "2026-12-05T10:00:00.000Z";

/** The launch studio settings, as the seed stores them. */
export const launchStudio: StudioSettingsDocument =
  launchDocuments(now).studioSettings;

/** Fresh repositories with the launch content, read by the pages. */
export async function setLaunchContent(): Promise<Repositories> {
  const repositories = createMemoryRepositories();
  await seedContent(repositories, now);
  setContentRepositories(repositories);
  return repositories;
}
