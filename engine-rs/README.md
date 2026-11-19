# engine-rs — the reference engine's Rust port

The TS reference engine in `../engine`, ported to Rust. **The semantics belong to `../engine`
(U3/B3).** This crate adds no rules of its own, and it counts as correct only when it reproduces
the same Golden Replay suite.

The goal is to put one core under all three consumers that currently implement the rules
separately (the TS reference, studio's TS copy, runtime's C#).

| Consumer | Connection | Artifact |
|---|---|---|
| Unity (`liv_ay_runtime`) | C ABI + P/Invoke (`bindings/csharp/LivayEngine.cs`) | `liblivay_engine.dylib` · `.so` · `.dll`, iOS `liblivay_engine.a` |
| Studio (browser) | WASM (`--features wasm`) | `livay_engine.wasm` + wasm-bindgen glue |
| Rust | the crate itself | `livay-engine` |

Every binding exchanges JSON and answers with the same envelope:
`{"ok": <value>}` or `{"error": {"code", "message"}}`. Error codes are the same as the TS `EngineError` ones
(`ILLEGAL_MOVE`, `GAME_ENDED`, …).

## Verification

```bash
cargo test --release
```

- `tests/conformance.rs` — walks every fixture in `../fixtures/manifest.json` and compares snapshots with the
  protocol rule (key order ignored, array order strict, a missing key differs from `null`).
- `tests/oracle.rs` — compares every state of every replay with the TS engine's answers: legal moves per player
  (order and tags included), `playableMoves`, `view` per viewer, and the error code for illegal commands.
  Snapshot comparison cannot see the order of the legal-move list (a mutation that reversed the sort passed the
  snapshot comparison; the oracle caught it as 701 mismatches).

Regenerate the oracle whenever the TS engine changes (from the repo root):

```bash
npx vite-node engine-rs/tools/oracle.ts
```

The order for a new mechanic is unchanged: **contract proposal → TS reference → fixture → this port**.

## Builds

```bash
cargo build --release                                            # macOS dylib / staticlib
cargo build --release --target aarch64-apple-ios                 # iOS staticlib
cargo build --release --target wasm32-unknown-unknown --features wasm
wasm-bindgen --target web --out-dir pkg target/wasm32-unknown-unknown/release/livay_engine.wasm
```

## Out of scope for now

- **Loader validation** (JSON Schema, referential integrity, capability gate) stays in the TS `validate.ts` ·
  `references.ts` · `capabilities.ts`. This crate rejects only definitions it cannot parse.
- **Behaviour on crash paths**: where the TS engine would throw a `TypeError` (for example, `gain` on a game with no
  resource ledger), this port creates an empty ledger and carries on. Definitions that pass schema validation never
  reach those paths.
- **JS integer-like keys**: JS objects iterate keys such as `"1"` first. All current fixtures use non-numeric ids,
  so this is not reproduced.
