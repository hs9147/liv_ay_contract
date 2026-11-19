//! Golden Replay conformance (decision B3): walk `../fixtures/manifest.json`, replay
//! every fixture with this engine and compare each snapshot structurally — object key
//! order ignored, array order strict, a missing key differs from a null one. The same
//! rule `tools/conformance.ts` defines for every implementation.

use std::fs;
use std::path::{Path, PathBuf};

use livay_engine::{create_initial_state, replay, Command, GameDefinition};
use serde_json::Value;

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("fixtures")
}

fn read(path: &Path) -> Value {
    serde_json::from_str(&fs::read_to_string(path).unwrap_or_else(|e| panic!("{}: {e}", path.display())))
        .unwrap_or_else(|e| panic!("{}: {e}", path.display()))
}

/// First differing path, or None when structurally equal.
pub fn diff(a: &Value, b: &Value, path: &str) -> Option<String> {
    match (a, b) {
        (Value::Object(x), Value::Object(y)) => {
            for k in x.keys().chain(y.keys()) {
                match (x.get(k), y.get(k)) {
                    (Some(va), Some(vb)) => {
                        if let Some(d) = diff(va, vb, &format!("{path}.{k}")) {
                            return Some(d);
                        }
                    }
                    (va, vb) => return Some(format!("{path}.{k}: {va:?} vs {vb:?}")),
                }
            }
            None
        }
        (Value::Array(x), Value::Array(y)) => {
            if x.len() != y.len() {
                return Some(format!("{path}: length {} vs {}", x.len(), y.len()));
            }
            x.iter().zip(y).enumerate().find_map(|(i, (va, vb))| diff(va, vb, &format!("{path}[{i}]")))
        }
        (Value::Number(x), Value::Number(y)) if x.as_f64() == y.as_f64() => None,
        _ if a == b => None,
        _ => Some(format!("{path}: {a} vs {b}")),
    }
}

#[test]
fn every_fixture_replays_to_its_recorded_snapshots() {
    let manifest = read(&fixtures().join("manifest.json"));
    let entries = manifest["fixtures"].as_array().expect("fixtures[]");
    assert!(!entries.is_empty());
    let mut failures = vec![];
    let mut replayed = 0;
    let mut commands_total = 0;

    for entry in entries {
        let id = entry["id"].as_str().unwrap();
        let def_value = read(&fixtures().join(entry["definition"].as_str().unwrap()));
        let def: GameDefinition = match serde_json::from_value(def_value) {
            Ok(d) => d,
            Err(e) => {
                failures.push(format!("{id}: definition does not parse: {e}"));
                continue;
            }
        };
        if let Err(e) = create_initial_state(&def) {
            failures.push(format!("{id}: initial state: {e}"));
            continue;
        }
        let Some(replay_path) = entry["replay"].as_str() else { continue };
        let file = read(&fixtures().join(replay_path));
        let commands: Vec<Command> = match serde_json::from_value(file["commands"].clone()) {
            Ok(c) => c,
            Err(e) => {
                failures.push(format!("{id}: commands do not parse: {e}"));
                continue;
            }
        };
        let recorded = file["snapshots"].as_array().unwrap();
        let derived = match replay(&def, &commands) {
            Ok(s) => s,
            Err((i, e)) => {
                failures.push(format!("{id}: command {i} rejected: {}", e.code));
                continue;
            }
        };
        if derived.len() != recorded.len() {
            failures.push(format!("{id}: {} snapshots recorded, {} derived", recorded.len(), derived.len()));
            continue;
        }
        for (i, (state, want)) in derived.iter().zip(recorded).enumerate() {
            let got = serde_json::to_value(state).unwrap();
            if let Some(d) = diff(&got, want, "") {
                failures.push(format!("{id}: snapshot {i} differs at {d}"));
                break;
            }
        }
        // The manifest's one-line outcome must match too.
        if let Some(outcome) = entry.get("outcome") {
            let last = serde_json::to_value(derived.last().unwrap()).unwrap();
            if last["status"] != outcome["status"] || last["winner"] != outcome["winner"] {
                failures.push(format!("{id}: outcome {} / {} vs manifest {outcome}", last["status"], last["winner"]));
            }
        }
        replayed += 1;
        commands_total += commands.len();
    }

    eprintln!("conformance: {} fixtures, {replayed} replays, {commands_total} commands", entries.len());
    assert!(failures.is_empty(), "DRIFT:\n  {}", failures.join("\n  "));
}
