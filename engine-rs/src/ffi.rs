//! C ABI for native hosts (Unity via P/Invoke; `[DllImport("livay_engine")]`, or
//! `"__Internal"` on iOS where the static library is linked into the player).
//!
//! Conventions: every string crossing the boundary is NUL-terminated UTF-8. Strings
//! returned by this library are owned by the caller and must be released with
//! [`livay_string_free`]; an engine handle with [`livay_engine_free`]. Results are
//! JSON envelopes (see [`crate::api`]). No call unwinds across the boundary: a panic
//! becomes an `INTERNAL` error envelope (or a null handle).

use std::ffi::{c_char, CStr, CString};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::ptr;

use crate::api::Engine;

pub struct LivayEngine(Engine);

fn into_c(s: String) -> *mut c_char {
    // Interior NULs cannot occur in serde_json output; guard anyway rather than panic.
    CString::new(s).unwrap_or_else(|_| CString::new("{\"error\":{\"code\":\"INTERNAL\",\"message\":\"NUL in output\"}}").unwrap()).into_raw()
}

unsafe fn str_arg<'a>(p: *const c_char) -> Option<&'a str> {
    if p.is_null() {
        return None;
    }
    CStr::from_ptr(p).to_str().ok()
}

fn bad_arg(name: &str) -> String {
    format!("{{\"error\":{{\"code\":\"INVALID_ARGUMENT\",\"message\":\"{name} is null or not UTF-8\"}}}}")
}

fn guarded(f: impl FnOnce() -> String) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(f))
        .unwrap_or_else(|_| "{\"error\":{\"code\":\"INTERNAL\",\"message\":\"engine panicked\"}}".to_string());
    into_c(out)
}

/// Parse a definition. Returns null on failure; when `error_out` is non-null it then
/// receives an error envelope the caller must free.
///
/// # Safety
/// `definition_json` must be a valid NUL-terminated string; `error_out` null or writable.
#[no_mangle]
pub unsafe extern "C" fn livay_engine_new(definition_json: *const c_char, error_out: *mut *mut c_char) -> *mut LivayEngine {
    let result = catch_unwind(AssertUnwindSafe(|| match str_arg(definition_json) {
        None => Err(bad_arg("definition_json")),
        Some(text) => Engine::new(text),
    }))
    .unwrap_or_else(|_| Err("{\"error\":{\"code\":\"INTERNAL\",\"message\":\"engine panicked\"}}".to_string()));
    match result {
        Ok(engine) => Box::into_raw(Box::new(LivayEngine(engine))),
        Err(e) => {
            if !error_out.is_null() {
                *error_out = into_c(e);
            }
            ptr::null_mut()
        }
    }
}

/// # Safety
/// `engine` must come from [`livay_engine_new`] and not be used afterwards.
#[no_mangle]
pub unsafe extern "C" fn livay_engine_free(engine: *mut LivayEngine) {
    if !engine.is_null() {
        drop(Box::from_raw(engine));
    }
}

/// # Safety
/// `s` must come from this library and not be used afterwards.
#[no_mangle]
pub unsafe extern "C" fn livay_string_free(s: *mut c_char) {
    if !s.is_null() {
        drop(CString::from_raw(s));
    }
}

macro_rules! engine_or_err {
    ($e:expr) => {
        match $e.as_ref() {
            Some(LivayEngine(engine)) => engine,
            None => return bad_arg("engine"),
        }
    };
}

/// # Safety
/// `engine` must be a live handle.
#[no_mangle]
pub unsafe extern "C" fn livay_initial_state(engine: *const LivayEngine) -> *mut c_char {
    guarded(|| engine_or_err!(engine).initial_state())
}

/// # Safety
/// `engine` must be a live handle; string arguments NUL-terminated.
#[no_mangle]
pub unsafe extern "C" fn livay_apply(engine: *const LivayEngine, state_json: *const c_char, command_json: *const c_char) -> *mut c_char {
    guarded(|| {
        let engine = engine_or_err!(engine);
        let (Some(state), Some(cmd)) = (str_arg(state_json), str_arg(command_json)) else {
            return bad_arg("state_json/command_json");
        };
        engine.apply(state, cmd)
    })
}

/// Legal moves for `player`; pass null for the active player.
///
/// # Safety
/// `engine` must be a live handle; string arguments NUL-terminated or (player) null.
#[no_mangle]
pub unsafe extern "C" fn livay_legal_moves(engine: *const LivayEngine, state_json: *const c_char, player: *const c_char) -> *mut c_char {
    guarded(|| {
        let engine = engine_or_err!(engine);
        let Some(state) = str_arg(state_json) else { return bad_arg("state_json") };
        engine.legal_moves(state, str_arg(player))
    })
}

/// # Safety
/// `engine` must be a live handle; `state_json` NUL-terminated.
#[no_mangle]
pub unsafe extern "C" fn livay_playable_moves(engine: *const LivayEngine, state_json: *const c_char) -> *mut c_char {
    guarded(|| {
        let engine = engine_or_err!(engine);
        let Some(state) = str_arg(state_json) else { return bad_arg("state_json") };
        engine.playable_moves(state)
    })
}

/// # Safety
/// `engine` must be a live handle; string arguments NUL-terminated.
#[no_mangle]
pub unsafe extern "C" fn livay_view(engine: *const LivayEngine, state_json: *const c_char, viewer: *const c_char) -> *mut c_char {
    guarded(|| {
        let engine = engine_or_err!(engine);
        let (Some(state), Some(viewer)) = (str_arg(state_json), str_arg(viewer)) else {
            return bad_arg("state_json/viewer");
        };
        engine.view(state, viewer)
    })
}

/// # Safety
/// `engine` must be a live handle; `commands_json` NUL-terminated.
#[no_mangle]
pub unsafe extern "C" fn livay_replay(engine: *const LivayEngine, commands_json: *const c_char) -> *mut c_char {
    guarded(|| {
        let engine = engine_or_err!(engine);
        let Some(cmds) = str_arg(commands_json) else { return bad_arg("commands_json") };
        engine.replay(cmds)
    })
}

/// `{"contract": "<version>", "engine": "rust"}` — caller frees.
#[no_mangle]
pub extern "C" fn livay_version() -> *mut c_char {
    into_c(crate::api::version_info().to_string())
}
