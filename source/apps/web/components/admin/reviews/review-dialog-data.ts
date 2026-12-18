export const REMOVAL_REASONS = [
  "spam",
  "abuse",
  "threat",
  "private_information",
  "unrelated",
] as const;

/** The codes the routes answer that have their own text; any other is a general failure. */
export const KNOWN_REVIEW_ERRORS = ["not_found", "transition_not_allowed"];
