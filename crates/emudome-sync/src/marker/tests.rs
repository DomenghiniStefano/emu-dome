//! The marker's keys and what each phase means to another device, every case.

use super::{
    closing_refresh_due, heartbeat_due, in_use, may_mark, InUse, Marker, Phase, CLOSING_BEAT,
    CLOSING_REFRESH, CLOSING_STALE, HEARTBEAT, STALE_AFTER,
};
use crate::drive::Properties;

fn marker(device: &str, beat: u64) -> Marker {
    with_phase(device, beat, Phase::Open)
}

fn with_phase(device: &str, beat: u64, phase: Phase) -> Marker {
    Marker {
        device: device.into(),
        name: "PC-SALOTTO".into(),
        since: 100,
        beat,
        phase,
    }
}

/// The folder's `appProperties` after `change` was applied over `props` (as Drive does).
fn apply(
    mut props: Properties,
    change: &std::collections::BTreeMap<String, Option<String>>,
) -> Properties {
    for (k, v) in change {
        match v {
            Some(v) => {
                props.insert(k.clone(), v.clone());
            }
            None => {
                props.remove(k);
            }
        }
    }
    props
}

const OLD_KEYS: [&str; 4] = ["inUseDevice", "inUseName", "inUseSince", "inUseBeat"];

#[test]
fn reads_what_it_writes_in_every_phase_and_clears_every_key() {
    for phase in [
        Phase::Open,
        Phase::Closing {
            closed: 4_000,
            done: 10,
            total: 30,
        },
        Phase::NotUploaded { closed: 4_000 },
    ] {
        let m = with_phase("dev-a", 5_000, phase);
        let props = apply(Properties::new(), &m.set());
        assert_eq!(Marker::read(&props), Some(m.clone()), "{phase:?}");
        assert_eq!(
            Marker::clear().keys().collect::<Vec<_>>(),
            m.set().keys().collect::<Vec<_>>()
        );
        assert!(apply(props, &Marker::clear()).is_empty());
    }
    let props = apply(Properties::new(), &marker("dev-a", 5_000).set());
    let mut broken = props.clone();
    broken.insert("inUseBeat".into(), "soon".into());
    assert_eq!(Marker::read(&broken), None);
    assert_eq!(Marker::read(&Properties::new()), None);
}

#[test]
fn a_phase_written_over_another_leaves_none_of_its_keys() {
    let closing = with_phase(
        "dev-a",
        5_000,
        Phase::Closing {
            closed: 4_000,
            done: 1,
            total: 2,
        },
    );
    let props = apply(Properties::new(), &closing.set());
    let failed = with_phase("dev-a", 6_000, Phase::NotUploaded { closed: 4_000 });
    let props = apply(props, &failed.set());
    assert!(!props.contains_key("inUseDone"));
    assert!(!props.contains_key("inUseTotal"));
    assert_eq!(Marker::read(&props), Some(failed));
    // Played again here: open, nothing of the close left.
    let open = marker("dev-a", 7_000);
    let props = apply(props, &open.set());
    assert_eq!(props.len(), 4);
    assert_eq!(Marker::read(&props), Some(open));
}

#[test]
fn an_older_build_sees_the_four_keys_and_its_own_writes_undo_the_phase() {
    let failed = with_phase("phone", 5_000, Phase::NotUploaded { closed: 5_000 });
    let props = apply(Properties::new(), &failed.set());
    // What an older build reads: a whole marker of the four keys, fresh at the close.
    for k in OLD_KEYS {
        assert!(props.contains_key(k), "{k}");
    }
    assert_eq!(props["inUseBeat"], "5000");

    // An older build plays the game anyway: its heartbeat writes the four keys only.
    let mut older = props.clone();
    older.insert("inUseDevice".into(), "old-pc".into());
    older.insert("inUseName".into(), "Old PC".into());
    older.insert("inUseSince".into(), "9000".into());
    older.insert("inUseBeat".into(), "9000".into());
    let read = Marker::read(&older).unwrap();
    assert_eq!(read.device, "old-pc");
    assert_eq!(read.phase, Phase::Open);

    // Then its release removes the four keys: what is left is no marker at all.
    for k in OLD_KEYS {
        older.remove(k);
    }
    assert_eq!(Marker::read(&older), None);
    assert_eq!(in_use(None, "me", 10_000), InUse::Free);

    // A state this build does not know (a later one's) reads as open.
    let mut later = apply(Properties::new(), &marker("pc", 5_000).set());
    later.insert("inUseState".into(), "somethingNew".into());
    later.insert("inUseStateBeat".into(), "5000".into());
    assert_eq!(Marker::read(&later).unwrap().phase, Phase::Open);
}

#[test]
fn says_who_plays_and_forgets_a_silent_device() {
    let now = 1_000_000_000;
    assert_eq!(in_use(None, "me", now), InUse::Free);
    assert_eq!(in_use(Some(&marker("me", 0)), "me", now), InUse::Here);
    assert_eq!(
        in_use(Some(&marker("other", now - STALE_AFTER)), "me", now),
        InUse::Elsewhere {
            name: "PC-SALOTTO".into(),
            since: 100,
            beat: now - STALE_AFTER
        }
    );
    assert_eq!(
        in_use(Some(&marker("other", now - STALE_AFTER - 1)), "me", now),
        InUse::Free
    );
    // The other device's clock is ahead.
    assert!(matches!(
        in_use(Some(&marker("other", now + 60_000)), "me", now),
        InUse::Elsewhere { .. }
    ));
    assert!(!heartbeat_due(now, now + HEARTBEAT - 1));
    assert!(heartbeat_due(now, now + HEARTBEAT));
    const {
        assert!(
            STALE_AFTER >= 3 * HEARTBEAT,
            "a few missed beats before stale"
        )
    };
}

#[test]
fn a_closing_device_is_waited_for_until_it_goes_silent_then_it_did_not_upload() {
    let now = 1_000_000_000;
    let closing = |beat| {
        with_phase(
            "other",
            beat,
            Phase::Closing {
                closed: now - 5_000,
                done: 3,
                total: 9,
            },
        )
    };
    assert_eq!(
        in_use(Some(&closing(now - CLOSING_STALE)), "me", now),
        InUse::Closing {
            name: "PC-SALOTTO".into(),
            done: 3,
            total: 9,
            beat: now - CLOSING_STALE
        }
    );
    assert_eq!(
        in_use(Some(&closing(now - CLOSING_STALE - 1)), "me", now),
        InUse::NotUploaded {
            name: "PC-SALOTTO".into(),
            closed: now - 5_000
        }
    );
    assert!(matches!(
        in_use(Some(&closing(now + 60_000)), "me", now),
        InUse::Closing { .. }
    ));
    // This device's own closing marker is its own.
    let mine = with_phase(
        "me",
        0,
        Phase::Closing {
            closed: 0,
            done: 0,
            total: 0,
        },
    );
    assert_eq!(in_use(Some(&mine), "me", now), InUse::Here);
    const {
        assert!(CLOSING_STALE >= 4 * CLOSING_BEAT, "a few missed writes");
        assert!(CLOSING_REFRESH < CLOSING_BEAT);
        assert!(CLOSING_STALE < STALE_AFTER, "a dead push is told sooner");
    };
}

#[test]
fn a_device_that_did_not_upload_is_told_whatever_the_time() {
    let failed = with_phase("other", 1_000, Phase::NotUploaded { closed: 900 });
    for now in [0, 1_000, 1_000 + STALE_AFTER + 1, u64::MAX] {
        assert_eq!(
            in_use(Some(&failed), "me", now),
            InUse::NotUploaded {
                name: "PC-SALOTTO".into(),
                closed: 900
            }
        );
    }
    assert_eq!(in_use(Some(&failed), "other", 5), InUse::Here);
    assert_eq!(Phase::NotUploaded { closed: 900 }.closed(), Some(900));
    assert_eq!(Phase::Open.closed(), None);
}

#[test]
fn a_closing_marker_is_written_again_when_it_moved_or_after_its_beat() {
    assert!(!closing_refresh_due(
        1_000,
        (0, 10),
        1_000 + CLOSING_REFRESH,
        (0, 10)
    ));
    assert!(closing_refresh_due(
        1_000,
        (0, 10),
        1_000 + CLOSING_REFRESH,
        (5, 10)
    ));
    assert!(closing_refresh_due(1_000, (0, 0), 1_000, (0, 10)));
    assert!(!closing_refresh_due(
        1_000,
        (0, 10),
        1_000 + CLOSING_BEAT - 1,
        (0, 10)
    ));
    assert!(closing_refresh_due(
        1_000,
        (0, 10),
        1_000 + CLOSING_BEAT,
        (0, 10)
    ));
}

#[test]
fn only_its_own_marker_or_none_is_marked_after_the_close() {
    assert!(may_mark(None, "me"));
    assert!(may_mark(Some(&marker("me", 1)), "me"));
    assert!(may_mark(
        Some(&with_phase("me", 1, Phase::NotUploaded { closed: 1 })),
        "me"
    ));
    assert!(!may_mark(Some(&marker("other", 1)), "me"));
    assert!(!may_mark(
        Some(&with_phase("other", 1, Phase::NotUploaded { closed: 1 })),
        "me"
    ));
}
