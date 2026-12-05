//! Every Kotlin class the Rust code loads by name (`"it.domehub.emudome.platform.<Class>"` in
//! `src/`) is kept whole by `android/consumer-rules.pro`: R8 cannot see a JNI caller, and a class
//! it drops shows only on a release build, as a `ClassNotFoundException` at start (#195).
//! Blind spot: a class name built at run time, or written with slashes.

use std::fs;
use std::path::Path;

const PREFIX: &str = "\"it.domehub.emudome.platform.";

fn names_in(dir: &Path, out: &mut Vec<String>) {
    for entry in fs::read_dir(dir).expect("src is readable") {
        let path = entry.expect("src entry").path();
        if path.is_dir() {
            names_in(&path, out);
        } else if path.extension().is_some_and(|e| e == "rs") {
            let text = fs::read_to_string(&path).expect("source is readable");
            for (at, _) in text.match_indices(PREFIX) {
                let rest = &text[at + PREFIX.len()..];
                let name: String = rest
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
                    .collect();
                if !name.is_empty() && rest[name.len()..].starts_with('"') {
                    out.push(name);
                }
            }
        }
    }
}

#[test]
fn every_class_rust_loads_is_kept_from_r8() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let rules = fs::read_to_string(root.join("android/consumer-rules.pro")).expect("rules file");
    let mut names = Vec::new();
    names_in(&root.join("src"), &mut names);
    names.sort();
    names.dedup();
    assert!(
        names.iter().any(|n| n == "SystemBridge"),
        "the scan finds the class names: {names:?}"
    );
    let missing: Vec<&String> = names
        .iter()
        .filter(|n| {
            !rules.contains(&format!(
                "-keep class it.domehub.emudome.platform.{n} {{ *; }}"
            ))
        })
        .collect();
    assert!(
        missing.is_empty(),
        "android/consumer-rules.pro does not keep {missing:?}"
    );
}
