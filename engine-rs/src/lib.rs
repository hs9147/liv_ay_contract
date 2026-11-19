//! Liv-ay Game Definition engine — Rust port of the TypeScript reference engine.
//!
//! Semantics belong to `../engine` (decision U3/B3): this crate adds nothing of its
//! own and is correct exactly when it reproduces the Golden Replay suite in
//! `../fixtures`. One core, three bindings:
//!
//! - Rust: the functions re-exported below.
//! - C ABI ([`ffi`]): Unity (P/Invoke) and any other native host. JSON in, JSON out.
//! - WASM ([`wasm`], feature `wasm`): Studio in the browser. Same JSON envelope.

pub mod api;
pub mod board;
pub mod engine;
pub mod ffi;
pub mod primitives;
pub mod types;
#[cfg(feature = "wasm")]
pub mod wasm;

pub use engine::{
    active_player, apply_command, create_initial_state, legal_moves, legal_moves_for, order_of, playable_moves,
    pseudo_moves_for, replay, view, EngineError,
};
pub use types::*;

/// Contract version this port tracks (`../package.json`).
pub const CONTRACT_VERSION: &str = env!("CARGO_PKG_VERSION");
