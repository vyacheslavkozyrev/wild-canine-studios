import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";
import { setLaunchContent } from "./content-helpers";

// The web tests run from the web app's folder, as `next build` and `next dev`
// do, so the content loader finds `content/` there (F-06 D4).
process.chdir(join(dirname(fileURLToPath(import.meta.url)), ".."));

// Next's data cache needs a running server: here a cached read reads every
// time. The pages read the launch content from in-memory repositories (F-07).
vi.mock("next/cache", () => ({
  unstable_cache: (read: () => Promise<unknown>) => read,
  revalidateTag: () => undefined,
}));
await setLaunchContent();
