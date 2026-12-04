import { NotFoundBody } from "../../components/not-found-body";

// The not-found page inside the frame for a `notFound()` raised by a page of
// the locale tree, in the language of the address (F-05 AC-022, screen 09);
// the locale layout gives it the header and footer. Addresses that match no
// route get `app/global-not-found.tsx`.
export default function LocaleNotFound() {
  return <NotFoundBody />;
}
