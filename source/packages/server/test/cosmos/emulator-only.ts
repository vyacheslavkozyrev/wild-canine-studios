import { cosmosSettingsFromEnv, type Environment } from "../../src/index";

// The emulator run creates a database for every suite, so it refuses any
// account but the local emulator (F-07 AC-010): only the emulator signs in
// with a key (AC-009); a managed identity means a real account.
export function emulatorOnly(env: Environment): Environment {
  if (cosmosSettingsFromEnv(env).auth.kind !== "emulatorKey") {
    throw new Error(
      "test:cosmos runs only against the local emulator: set COSMOS_KEY and a localhost COSMOS_ENDPOINT",
    );
  }
  return env;
}
