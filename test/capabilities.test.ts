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

  // The example is READ FROM the vocabulary rather than named here. Every cell this
  // test hardcoded got implemented out from under it — hex, then track, then capture,
  // then bid — and the move axis now has no deferred option at all. Deriving the
  // example ends that churn: whatever is deferred today is what the gate must reject,
  // and when nothing is deferred on an axis there is nothing to assert.
  const deferredOf = (axis: keyof typeof vocabulary.axes) =>
    vocabulary.axes[axis].options.find((o) => o.coverage === "deferred")?.id;

  it("rejects whatever the vocabulary currently defers, with a readable reason", () => {
    const board = deferredOf("board");
    expect(board, "no deferred board option to test the gate with").toBeDefined();
    const def = { ...gonu, board: { type: board, nodes: ["a"], edges: [] } } as unknown as GameDefinition;
    expect(checkCapabilities(def)).toEqual([{ axis: "Space / Board", value: board, reason: "deferred" }]);
    expect(() => assertSupported(def)).toThrow(/not yet executable/);
  });

  it("has no deferred move rule left to reject", () => {
    // Not a vacuous assertion: it records that every classified action verb is now
    // executable, and it fails the day a new one is registered — which is exactly
    // when this gate needs a move-axis case again.
    expect(deferredOf("move")).toBeUndefined();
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
