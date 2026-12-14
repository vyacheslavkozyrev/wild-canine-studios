"use client";

import { createContext, useContext } from "react";
import type { PublishedResult } from "../../../lib/gallery-requests";

// The result of publishing, held by the workspace for the page's lifetime so the published
// panel can show the one-time password (F-18 AC-007). It is state in the browser only: after a
// reload it is gone and the password is not recoverable (AC-037).
const PublishedResultContext = createContext<PublishedResult | undefined>(
  undefined,
);

export const PublishedResultProvider = PublishedResultContext.Provider;

export function usePublishedResult(): PublishedResult | undefined {
  return useContext(PublishedResultContext);
}
