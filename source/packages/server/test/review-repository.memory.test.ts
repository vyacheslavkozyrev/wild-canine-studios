import { describe } from "vitest";
import { createMemoryReviewRepository } from "../src/index";
import { reviewContract } from "./review-repository.contract";

describe("F-22 AC-040 in-memory review repository", () => {
  reviewContract(createMemoryReviewRepository);
});
