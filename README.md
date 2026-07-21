# liv_ay_contract

**Game Definition** — the single contract that links `liv_ay_studio`, `liv_ay_backend`, and `liv_ay_runtime`. A game is defined by data (JSON), not code; the runtime executes the Definition. Studio and Runtime never talk directly — their only shared artifact is this repo's versioned output (repo-operations-final §5).

This is **not a library of specific game rules**. It is a **sandbox that decomposes any board game into orthogonal element categories and reassembles them** — a game is a vector across those axes plus a rule graph over general primitives. The design centre is the **element taxonomy + composition matrix**, not chess or gonu; those are single points in the matrix. See **[docs/boardgame-element-matrix-v1.0.md](./docs/boardgame-element-matrix-v1.0.md)** — grounded in board-game literature (Ludii/ludemes, GGP/GDL, Engelstein's *Building Blocks*, BGG mechanisms, MDA).

## Layout

```
docs/        # Element taxonomy & composition matrix — the design centre
schema/      # game-definition.schema.json (executable subset) + element-vocabulary.json (the matrix as data)
engine/      # TypeScript reference engine + Loader capability gate — authoritative semantics (B3)
fixtures/    # Golden Replay: command sequences + expected state snapshots (§4.1)
codegen/     # TS/C#/Python type + validator generation      — Phase 3b+
migrations/  # Definition migrations across major versions   — added when a v2 major lands
```

`codegen/` and `migrations/` are intentionally absent until needed (avoids speculative scaffolding); they are added when the first consumer package and the first major bump require them.

## What this increment ships (Phase 3a foundation)

- **Schema v1** (`schema/game-definition.schema.json`): `nodeGraph` board, pieces, sequential turns, the `slide-adjacent-empty` move rule, and the `noLegalMoves` win primitive.
- **Deterministic reference engine** (`engine/`): `createInitialState`, `legalMoves`, `applyCommand`, `replay`. Same command sequence ⇒ same state (B4) — the precondition for Golden Replay parity between this TS engine and the Unity C# engine.
- **Primitive library** (`engine/primitives.ts`): rules are combinations of general primitives, never named per-game rules (§3.1). v1 ships `noLegalMoves`.
- **Fixture** `well-gonu`: 우물고누 with simplified v1 rules, proving the schema→engine→replay loop end to end.

### Not yet (next increments toward the Phase 3a DoD)

The Phase 3a Definition-of-Done is 고누·체스·장기 playable by JSON swap alone with 30+ Golden Replay fixtures. That needs **capture** and **typed piece movement** primitives plus a **check / threat** primitive (체스 checkmate = `IsThreatened(King) AND NoLegalMoves(owner)`). Those primitives — and chess/janggi fixtures — are deliberately deferred to keep this increment minimal and each primitive general.

## Develop

```bash
npm install
npm run test        # vitest: schema validation + Golden Replay determinism
npm run typecheck   # tsc --noEmit
```

## Versioning

Consumers depend on a version coordinate (`contract vX.Y.Z`), never on source or git submodules (repo-operations-final §3.4). Each repo declares its supported range (e.g. `>=1.0 <2.0`).
