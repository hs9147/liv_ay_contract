//! The JSON boundary every binding shares. A host holds an [`Engine`] (a parsed
//! definition) and passes states and commands as JSON; every call answers with an
//! envelope — `{"ok": <value>}` or `{"error": {"code", "message"}}` — so a host never
//! has to tell a crash from a rejected move by catching anything.

use serde::Serialize;
use serde_json::{json, Value};

use crate::engine::{self, EngineError};
use crate::types::{Command, GameDefinition, GameState};

pub struct Engine {
    def: GameDefinition,
}

fn ok<T: Serialize>(v: T) -> String {
    json!({ "ok": v }).to_string()
}

fn err(code: &str, message: impl std::fmt::Display) -> String {
    json!({ "error": { "code": code, "message": message.to_string() } }).to_string()
}

fn from_engine(e: EngineError) -> String {
    err(&e.code, e.message)
}

fn parse<T: serde::de::DeserializeOwned>(what: &str, code: &str, text: &str) -> Result<T, String> {
    serde_json::from_str(text).map_err(|e| err(code, format!("{what}: {e}")))
}

impl Engine {
    /// Parse a Game Definition. Schema and reference validation stay with the TS
    /// loader for now (Studio lint); this rejects only what cannot be executed.
    pub fn new(def_json: &str) -> Result<Engine, String> {
        let def: GameDefinition = parse("definition", "INVALID_DEFINITION", def_json)?;
        Ok(Engine { def })
    }

    pub fn definition(&self) -> &GameDefinition {
        &self.def
    }

    pub fn initial_state(&self) -> String {
        match engine::create_initial_state(&self.def) {
            Ok(s) => ok(s),
            Err(e) => from_engine(e),
        }
    }

    pub fn apply(&self, state_json: &str, command_json: &str) -> String {
        let run = || -> Result<String, String> {
            let state: GameState = parse("state", "INVALID_STATE", state_json)?;
            let cmd: Command = parse("command", "UNKNOWN_COMMAND", command_json)?;
            engine::apply_command(&self.def, &state, &cmd).map(ok).map_err(from_engine)
        };
        run().unwrap_or_else(|e| e)
    }

    /// Legal moves for `player`, or for the active player when `player` is None.
    pub fn legal_moves(&self, state_json: &str, player: Option<&str>) -> String {
        match parse::<GameState>("state", "INVALID_STATE", state_json) {
            Ok(state) => ok(match player {
                Some(p) => engine::legal_moves_for(&self.def, &state, p),
                None => engine::legal_moves(&self.def, &state),
            }),
            Err(e) => e,
        }
    }

    pub fn playable_moves(&self, state_json: &str) -> String {
        match parse::<GameState>("state", "INVALID_STATE", state_json) {
            Ok(state) => ok(engine::playable_moves(&self.def, &state)),
            Err(e) => e,
        }
    }

    pub fn view(&self, state_json: &str, viewer: &str) -> String {
        match parse::<GameState>("state", "INVALID_STATE", state_json) {
            Ok(state) => ok(engine::view(&self.def, &state, viewer)),
            Err(e) => e,
        }
    }

    pub fn active_player(&self, state_json: &str) -> String {
        match parse::<GameState>("state", "INVALID_STATE", state_json) {
            Ok(state) => ok(engine::active_player(&self.def, &state)),
            Err(e) => e,
        }
    }

    /// Replay from the initial state. On a rejected command the error carries its index.
    pub fn replay(&self, commands_json: &str) -> String {
        let cmds: Vec<Command> = match parse("commands", "UNKNOWN_COMMAND", commands_json) {
            Ok(c) => c,
            Err(e) => return e,
        };
        match engine::replay(&self.def, &cmds) {
            Ok(states) => ok(states),
            Err((i, e)) => json!({ "error": { "code": e.code, "message": e.message, "index": i } }).to_string(),
        }
    }
}

/// Envelope for a failed `Engine::new`, for bindings that return strings only.
pub fn version_info() -> Value {
    json!({ "contract": crate::CONTRACT_VERSION, "engine": "rust" })
}
