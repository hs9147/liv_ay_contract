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

Filled matrix cells (each executable, each justified by a real reference game):

| Axis | Cell | Reference game (fixture) |
|------|------|--------------------------|
| A Space | `nodeGraph`, `squareGrid` (adjacency + coordinates) | 우물고누 / 틱택토·오목 |
| B Pieces | per-kind movement (typed pieces) | 여우와 사냥개 |
| E Actions | `slide-adjacent-empty`, `place`, `step` (+ replacement capture, + sliding range>1), `jump-capture` | …브레이크스루 / 미니 체크메이트 / 체커 |
| F Rules | `all` combinator (AND/NOT), royal check, `isThreatened` | 미니 체크메이트 |
| J Victory | `noLegalMoves`, `lineOfN`, `elimination`, `raceToGoal`, **checkmate**, **stalemate** | 7 games |

- **Deterministic reference engine** (`engine/`): move rules dispatch per axis-E option; victory per axis-J primitive or an `all(...)` combination. With a declared `royal`, moves that leave the king in check are filtered out (`pseudoMovesFor` vs `legalMovesFor`). Same command sequence ⇒ same state (B4).
- **Primitive library** (`engine/primitives.ts`): `noLegalMoves`, `lineOfN`, `elimination`, `raceToGoal`, `isThreatened` — general, reusable across ≥2 games (§8), never named per-game rules (§3.1).
- **The thesis, proven:** `tic-tac-toe` ↔ `gomoku` share one cell set, differing only in data (board size, `lineOfN` `n`) — engine byte-identical. `breakthrough` adds capture-by-replacement; `checkmate-mini` reaches the landmark **checkmate = `all(isThreatened, noLegalMoves)`** — a primitive combination, not a `ChessManager` (B2).

### Next cells

Tier 1 movement/capture/victory cells are essentially covered. **Special rules are conceptualized as their own axis (L)** — castling, en passant, promotion, kinging, cannon, forced capture, multi-jump decompose into general sub-mechanisms (State/Guard/Trigger/Effect/Constraint), never named per-game rules (B2). See the matrix doc, axis L; fill order is `transform-kind → history/flags → compound-move → screen/zone → mandatory/continue`. Beyond that, Tier 2/3 axes — turn phases (`D`), cards/decks (`B`), resources (`I`), hidden information (`G`) for splendor/avalon.

## Develop

```bash
npm install
npm run test        # vitest: schema validation + Golden Replay determinism
npm run typecheck   # tsc --noEmit
```

## Versioning

Consumers depend on a version coordinate (`contract vX.Y.Z`), never on source or git submodules (repo-operations-final §3.4). Each repo declares its supported range (e.g. `>=1.0 <2.0`).
