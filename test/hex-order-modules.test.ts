import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, buildBoard, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import ghDef from "../fixtures/gloomhaven-mini/definition.json";
import ghReplay from "../fixtures/gloomhaven-mini/replay.json";
import scenDef from "../fixtures/gloomhaven-scenario-mini/definition.json";
import scenReplay from "../fixtures/gloomhaven-scenario-mini/replay.json";

const gloomhaven = assertDefinition(ghDef) as GameDefinition;
const scenario = assertDefinition(scenDef) as GameDefinition;
const play = (card: string): Command => ({ type: "play", card });

describe("gloomhaven-mini — A.hex + D.variableOrder", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(gloomhaven)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(gloomhaven, ghReplay.commands as Command[])).toEqual(ghReplay.snapshots);
  });

  it("gives a hex six neighbours, not four or eight", () => {
    const board = buildBoard(gloomhaven);
    expect(board.adjacent("q1r1").sort()).toEqual(["q0r1", "q0r2", "q1r0", "q1r2", "q2r0", "q2r1"]);
    // Edges of the map simply have fewer.
    expect(board.adjacent("q0r0").sort()).toEqual(["q1r0", "q0r1"].sort());
  });

  it("slides along a hex direction, which no square grid offers", () => {
    // q3r0 -> q2r1 -> q1r2 is a straight line in axial space.
    const states = replay(gloomhaven, (ghReplay.commands as Command[]).slice(0, 6));
    const reachable = legalMoves(gloomhaven, states.at(-1)!).map((m) => m.to);
    expect(reachable).toContain("q1r2");
    expect(reachable).toContain("q2r1");
  });

  it("takes the round's order from the cards just played", () => {
    const [afterA, afterB] = replay(gloomhaven, [play("heavyStrike"), play("quickCut")]);
    expect(afterA.order).toBeUndefined(); // still the declared order mid-phase
    expect(afterA.initiative).toEqual({ A: 9 });
    // Both committed: initiative 1 beats 9, so the scoundrel's player leads from here.
    expect(afterB.order).toEqual(["B", "A"]);
    expect(legalMoves(gloomhaven, afterB).every((m) => m.piece === "scoundrel")).toBe(true);
  });

  it("keeps the declared order for ties (regression)", () => {
    const sameSpeed = {
      ...gloomhaven,
      playerDecks: { A: ["quickCut", "quickCut"], B: ["quickCut", "quickCut"] },
    } as GameDefinition;
    const afterB = replay(sameSpeed, [play("quickCut"), play("quickCut")]).at(-1)!;
    expect(afterB.order).toEqual(["A", "B"]);
  });
});

describe("gloomhaven-scenario-mini — C.modular (the map is built during play)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(scenario)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(scenario, scenReplay.commands as Command[])).toEqual(scenReplay.snapshots);
  });

  it("starts with the room the definition declares and nothing else", () => {
    const board = buildBoard(scenario);
    expect(board.nodes).toEqual(["r1a", "r1b", "r1c"]);
    expect(createInitialState(scenario).addedNodes).toBeUndefined();
  });

  it("grows when the door is opened", () => {
    const afterDoor = replay(scenario, [play("openDoor")]).at(-1)!;
    expect(afterDoor.addedNodes).toEqual(["r2a", "r2b"]);
    const board = buildBoard(scenario, afterDoor);
    expect(board.nodes).toContain("r2a");
    expect(board.adjacent("r1c")).toContain("r2a"); // the corridor exists now
  });

  it("makes the new room reachable, and not before", () => {
    const states = replay(scenario, scenReplay.commands as Command[]);
    // Command 3 walks the ally into r2a — a node that did not exist at setup.
    expect(states[3].pieces.ally).toBe("r2a");
    expect(buildBoard(scenario).nodes).not.toContain("r2a");
  });
});
