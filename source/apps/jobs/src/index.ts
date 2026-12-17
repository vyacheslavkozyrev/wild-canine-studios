import { app } from "@azure/functions";
import { registerDeliveryZip } from "./delivery-zip.js";
import { registerExpireDeposits } from "./expire-deposits.js";
import { registerGalleryLifecycle } from "./gallery-lifecycle.js";
import { registerPhotoPreview } from "./photo-preview.js";
import { registerReleaseCopy } from "./release-copy.js";

// The entry module of the Functions app. Jobs register their triggers here.
app.setup({});
registerReleaseCopy();
registerExpireDeposits();
registerPhotoPreview();
registerDeliveryZip();
registerGalleryLifecycle();
