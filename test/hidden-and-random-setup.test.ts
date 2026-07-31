import { describe, it, expect } from "vitest";
import { replay, createInitialState, view, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import syDef from "../fixtures/scotland-yard-hidden-mini/definition.json";
import syReplay from "../fixtures/scotland-yard-hidden-mini/replay.json";

const chase = assertDefinition(syDef) as GameDefinition;

describe("scotland-yard-hidden-mini — H.randomSetup + G.faceDownState", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(chase)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(chase, syReplay.commands as Command[])).toEqual(syReplay.snapshots);
  });

  it("deals the opening position instead of declaring it", () => {
    const init = createInitialState(chase);
    expect(chase.pieces!.find((p) => p.id === "mrx")!.node).toBeUndefined();
    expect(init.pieces.mrx).toBe("r0c4"); // drawn from the four candidates by seed 4
    expect(createInitialState(chase).pieces.mrx).toBe("r0c4"); // same seed, same deal (B4)
    // A different seed deals a different board.
    expect(createInitialState({ ...chase, rngSeed: 2 }).pieces.mrx).toBe("r0c5");
  });

  it("hides where he is from everyone but him", () => {
    const init = createInitialState(chase);
    expect(view(chase, init, "D").pieces).toEqual({ det: "r0c0", mrx: null });
    expect(view(chase, init, "X").pieces).toEqual({ det: "r0c0", mrx: "r0c4" });
  });

  it("hides him from players, not from the rules", () => {
    const final = replay(chase, syReplay.commands as Command[]).at(-1)!;
    // The detective stepped onto the square the table could not see, and the capture stood.
    expect(final.winner).toBe("D");
    expect(final.pieces.mrx).toBeNull();
  });

  it("leaves games without hidden pieces untouched (regression)", () => {
    const open = { ...chase, pieces: chase.pieces!.map((p) => ({ ...p, hidden: undefined })) } as GameDefinition;
    const init = createInitialState(open);
    expect(view(open, init, "D")).toEqual(init);
  });
});
