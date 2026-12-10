// Deliberate canary: contracts must never import the database package.
// tools/guards/src/boundaries.test.ts asserts that dependency-cruiser rejects this file.
import { createDb } from "@dr-pargal/db";

export const violation = createDb;
