import type { PricesAndDeliveryInput } from "@wcs/server";
import { withAdminRoute } from "../../../../auth/guard";
import {
  adminContent,
  adminMethodNotAllowed,
  adminResult,
  currentTime,
  dollarsField,
  readJsonBody,
} from "../admin-endpoint";

/**
 * Saves the prices and delivery through `savePricesAndDelivery` (F-11
 * AC-018, AC-023): the deposit (`deposit`) and the extra photo price
 * (`extraPhoto`) are typed in dollars, the delivery time is a number of days;
 * every other pricing setting stays as stored.
 */
export const PUT = withAdminRoute<unknown>(async (request) => {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const deposit = dollarsField(body.value.deposit, "depositCents");
  if (!deposit.ok) return adminResult(deposit);
  const extraPhoto = dollarsField(body.value.extraPhoto, "extraPhotoCents");
  if (!extraPhoto.ok) return adminResult(extraPhoto);
  // Only the shape is known here: `core` checks the days before the write.
  const deliveryDays = body.value
    .deliveryDays as PricesAndDeliveryInput["deliveryDays"];
  return adminResult(
    await adminContent().changes.savePricesAndDelivery(
      {
        depositCents: deposit.value,
        extraPhotoCents: extraPhoto.value,
        deliveryDays,
      },
      currentTime(),
    ),
  );
});

const notAllowed = adminMethodNotAllowed("PUT");
export {
  notAllowed as GET,
  notAllowed as POST,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
