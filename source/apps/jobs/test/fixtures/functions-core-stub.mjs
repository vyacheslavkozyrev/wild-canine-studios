// Preloaded with `node --import` by the built-entry test. It stands in for
// the Functions host's `@azure/functions-core`, so the `@azure/functions`
// package takes the host path and reports each trigger the app registers.
import Module from "node:module";
import process from "node:process";

const stub = {
  setProgrammingModel() {},
  registerFunction(metadata) {
    process.stdout.write(
      `REGISTERED ${JSON.stringify({ name: metadata.name, bindings: metadata.bindings })}\n`,
    );
    return Promise.resolve({});
  },
};

// `@azure/functions` is CommonJS and loads the host API with `require`.
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === "@azure/functions-core") return stub;
  return load.call(this, request, ...rest);
};
