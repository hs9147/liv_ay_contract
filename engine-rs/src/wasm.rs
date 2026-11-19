//! WASM binding (feature `wasm`) for Studio. The same JSON envelopes as the C ABI,
//! so the TS side parses one shape whichever engine it is talking to.

use wasm_bindgen::prelude::*;

use crate::api::Engine;

#[wasm_bindgen]
pub struct LivayEngine {
    inner: Engine,
}

#[wasm_bindgen]
impl LivayEngine {
    /// Throws the error envelope (a JSON string) when the definition cannot be parsed.
    #[wasm_bindgen(constructor)]
    pub fn new(definition_json: &str) -> Result<LivayEngine, JsValue> {
        Engine::new(definition_json).map(|inner| LivayEngine { inner }).map_err(|e| JsValue::from_str(&e))
    }

    #[wasm_bindgen(js_name = initialState)]
    pub fn initial_state(&self) -> String {
        self.inner.initial_state()
    }

    pub fn apply(&self, state_json: &str, command_json: &str) -> String {
        self.inner.apply(state_json, command_json)
    }

    #[wasm_bindgen(js_name = legalMoves)]
    pub fn legal_moves(&self, state_json: &str, player: Option<String>) -> String {
        self.inner.legal_moves(state_json, player.as_deref())
    }

    #[wasm_bindgen(js_name = playableMoves)]
    pub fn playable_moves(&self, state_json: &str) -> String {
        self.inner.playable_moves(state_json)
    }

    pub fn view(&self, state_json: &str, viewer: &str) -> String {
        self.inner.view(state_json, viewer)
    }

    pub fn replay(&self, commands_json: &str) -> String {
        self.inner.replay(commands_json)
    }
}

#[wasm_bindgen]
pub fn version() -> String {
    crate::api::version_info().to_string()
}
