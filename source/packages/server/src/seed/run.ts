import { readPhotoAsset } from "./photo-assets.js";
import { runSeed } from "./seed.js";

// `npm run seed -w @wcs/server` (F-07 AC-023): the script builds `core` and
// `server` and runs this file from `dist`, where every import resolves under
// Node.js (decision 42).

try {
  await runSeed({
    env: process.env,
    now: new Date().toISOString(),
    print: (line) => console.log(line),
    readAsset: readPhotoAsset,
  });
} catch (error) {
  // The seed's own errors name a variable, a document type and a code; an SDK
  // error (no connection, sign-in refused) carries no key or document content.
  const message = error instanceof Error ? error.message : "";
  console.error(
    message === "" ? "seed failed: no answer from the database" : message,
  );
  process.exitCode = 1;
}
