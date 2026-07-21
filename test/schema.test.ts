import { describe, it, expect } from "vitest";
import { validateDefinition } from "../engine/validate";
import definition from "../fixtures/well-gonu/definition.json";

describe("Game Definition schema", () => {
  it("accepts the well-gonu fixture", () => {
    const { valid, errors } = validateDefinition(definition);
    expect(errors).toEqual([]);
    expect(valid).toBe(true);
  });

  it("rejects a definition missing the board", () => {
    const { board, ...noBoard } = definition as Record<string, unknown>;
    expect(validateDefinition(noBoard).valid).toBe(false);
  });

  it("rejects an unsupported schemaVersion major", () => {
    const bad = { ...definition, schemaVersion: "2.0.0" };
    expect(validateDefinition(bad).valid).toBe(false);
  });

  it("rejects an unknown move rule", () => {
    const bad = { ...definition, moves: [{ id: "x", rule: "teleport" }] };
    expect(validateDefinition(bad).valid).toBe(false);
  });
});
