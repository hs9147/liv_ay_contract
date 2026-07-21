// Loader validation against the JSON Schema (B7). Consumers (studio/backend/
// runtime) validate every Definition before execution.

import Ajv, { type ErrorObject } from "ajv";
import schema from "../schema/game-definition.schema.json";
import type { GameDefinition } from "./types";

const ajv = new Ajv({ allErrors: true });
const validateFn = ajv.compile(schema);

export function validateDefinition(def: unknown): { valid: boolean; errors: ErrorObject[] } {
  const valid = validateFn(def) as boolean;
  return { valid, errors: validateFn.errors ?? [] };
}

export function assertDefinition(def: unknown): GameDefinition {
  const { valid, errors } = validateDefinition(def);
  if (!valid) {
    throw new Error("Invalid Game Definition: " + JSON.stringify(errors, null, 2));
  }
  return def as GameDefinition;
}
