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
  // then bid. Deriving it ends that churn: whatever each axis defers today is what the
  // gate must reject, and an axis with nothing deferred simply contributes no case.
  const deferredOf = (axis: keyof typeof vocabulary.axes) =>
    vocabulary.axes[axis].options.find((o) => o.coverage === "deferred")?.id;

  const cases: { axis: keyof typeof vocabulary.axes; title: string; withValue: (v: string) => GameDefinition }[] = [
    {
      axis: "board",
      title: "Space / Board",
      withValue: (v) => ({ ...gonu, board: { type: v, nodes: ["a"], edges: [] } }) as unknown as GameDefinition,
    },
    {
      axis: "move",
      title: "Actions / Moves",
      withValue: (v) => ({ ...gonu, moves: [{ id: "x", rule: v }] }) as unknown as GameDefinition,
    },
    {
      axis: "winPrimitive",
      title: "Scoring / Victory",
      withValue: (v) =>
        ({ ...gonu, winConditions: [{ primitive: v, subject: "active", outcome: "activeLoses" }] }) as unknown as GameDefinition,
    },
  ];

  it("rejects whatever each axis currently defers, with a readable reason", () => {
    const tested = cases.filter((c) => deferredOf(c.axis) !== undefined);
    expect(tested.length, "no axis defers anything — the gate has nothing to guard").toBeGreaterThan(0);
    for (const { axis, title, withValue } of tested) {
      const value = deferredOf(axis)!;
      const def = withValue(value);
      expect(checkCapabilities(def), `${axis}:${value}`).toEqual([{ axis: title, value, reason: "deferred" }]);
      expect(() => assertSupported(def)).toThrow(/not yet executable/);
    }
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
