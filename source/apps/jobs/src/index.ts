import { app } from "@azure/functions";
import { registerReleaseCopy } from "./release-copy";

// The entry module of the Functions app. Jobs register their triggers here.
app.setup({});
registerReleaseCopy();
