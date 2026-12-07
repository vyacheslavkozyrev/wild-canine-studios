import { registerHooks } from "node:module";

// `npm run seed -w @wcs/server` (F-07 AC-023): Node.js runs this file with its
// own type stripping (on by default from 22.18; `registerHooks` from 22.15).
// The workspace's imports have no extension (TypeScript's bundler resolution),
// so a relative import Node.js cannot find is retried with `.ts` and
// `/index.ts` before the seed is loaded. The hook lives in this process only.

const RELATIVE = /^\.{1,2}\//;

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (!RELATIVE.test(specifier) || /\.[cm]?[jt]s$/.test(specifier)) {
        throw error;
      }
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        try {
          return next(`${specifier}/index.ts`, context);
        } catch {
          throw error;
        }
      }
    }
  },
});

const { runSeed } = await import("./seed");
const { readPhotoAsset } = await import("./photo-assets");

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
