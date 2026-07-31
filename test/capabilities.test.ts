import { describe, it, expect } from "vitest";
import { checkCapabilities, assertSupported } from "../engine/capabilities";
import type { GameDefinition } from "../engine/types";
import rawDefinition from "../fixtures/well-gonu/definition.json";
import vocabulary from "../schema/element-vocabulary.json";

const gonu = rawDefinition as unknown as GameDefinition;

describe("Loader capability gate", () => {
  it("accepts a Definition using only supported element-matrix options", () => {
    expect(checkCapabilities(gonu)).toEqual([]);
    expect(() => assertSupported(gonu)).not.toThrow();
  });

  it("rejects a deferred board option with a readable reason", () => {
    const def = { ...gonu, board: { type: "track", nodes: ["a"], edges: [] } } as unknown as GameDefinition;
    const issues = checkCapabilities(def);
    expect(issues).toEqual([{ axis: "Space / Board", value: "track", reason: "deferred" }]);
    expect(() => assertSupported(def)).toThrow(/not yet executable/);
  });

  it("rejects a deferred move rule (capture)", () => {
    const def = { ...gonu, moves: [{ id: "cap", rule: "capture" as never }] };
    expect(checkCapabilities(def)).toEqual([{ axis: "Actions / Moves", value: "capture", reason: "deferred" }]);
  });

  it("flags an unknown option distinctly from a deferred one", () => {
    const def = { ...gonu, winConditions: [{ primitive: "teleportWin", subject: "active", outcome: "activeLoses" }] } as unknown as GameDefinition;
    expect(checkCapabilities(def)).toEqual([{ axis: "Scoring / Victory", value: "teleportWin", reason: "unknown" }]);
  });
});

describe("element vocabulary consistency", () => {
  it("keeps schema-backed axes (board/move/winPrimitive) mapped to a slot", () => {
    for (const key of ["board", "move", "winPrimitive"] as const) {
      expect(vocabulary.axes[key].slot).toBeTruthy();
    }
  });

  it("has every option tagged supported or deferred, ids unique per axis", () => {
    for (const axis of Object.values(vocabulary.axes)) {
      const ids = axis.options.map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const o of axis.options) expect(["supported", "deferred"]).toContain(o.coverage);
    }
  });
});
