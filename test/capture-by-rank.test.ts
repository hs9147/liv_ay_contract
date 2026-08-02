import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, view, assertDefinition, assertSupported, checkReferences } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import scDef from "../fixtures/stratego-contact-mini/definition.json";
import scReplay from "../fixtures/stratego-contact-mini/replay.json";

const contact = assertDefinition(scDef) as GameDefinition;
const after = (n: number) => replay(contact, (scReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;

describe("stratego-contact-mini — E.captureByRank (the capture decided by comparing, not by moving)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(contact)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(contact, scReplay.commands as Command[])).toEqual(scReplay.snapshots);
  });

  it("kills a losing attacker in place while the defender never moves", () => {
    const probed = after(1);
    expect(probed.pieces.aScout).toBeNull();
    expect(probed.pieces.bSergeant).toBe("r2c0");
  });

  it("advances a winning attacker exactly like an ordinary capture", () => {
    const avenged = after(3);
    expect(avenged.pieces.aMarshal).toBe("r1c0");
    expect(avenged.pieces.bSergeant).toBeNull();
  });

  it("leaves the square empty on a tie — both pieces removed", () => {
    const traded = after(6);
    expect(traded.pieces.aLieut).toBeNull();
    expect(traded.pieces.bLieut).toBeNull();
    // No other capture in the engine can vacate the destination square.
    expect(Object.values(traded.pieces).filter((n) => n === "r1c1")).toEqual([]);
  });

  it("keeps the doomed attack legal — ranks change resolution, never legality", () => {
    // The scout may charge the sergeant it cannot beat; with kindVisibility on it
    // cannot even know it cannot beat it. The move is offered, tagged for comparison.
    const opening = legalMovesFor(contact, createInitialState(contact), "A");
    const charge = opening.find((m) => m.piece === "aScout" && m.to === "r2c0")!;
    expect(charge.captures).toBe("bSergeant");
    expect(charge.resolve).toBe("byRank");
  });

  it("hides the defender's kind from the attacker until the fight teaches it", () => {
    const aView = view(contact, createInitialState(contact), "A");
    expect(aView.kinds!.bSergeant).toBe("hidden");
  });

  it("rejects a rank for a kind nothing is", () => {
    const typo = JSON.parse(JSON.stringify(scDef)) as GameDefinition;
    typo.ranks = { ...typo.ranks, colonel: 8 };
    expect(checkReferences(typo)).toEqual([
      { path: "ranks.colonel", value: "colonel", expected: "a kind some piece has" },
    ]);
  });

  it("ends by elimination once the trade empties B's side", () => {
    const final = replay(contact, scReplay.commands as Command[]).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("A");
  });
});
