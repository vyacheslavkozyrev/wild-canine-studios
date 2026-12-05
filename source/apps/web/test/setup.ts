import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The web tests run from the web app's folder, as `next build` and `next dev`
// do, so the content loader finds `content/` there (F-06 D4).
process.chdir(join(dirname(fileURLToPath(import.meta.url)), ".."));
