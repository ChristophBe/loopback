use std::sync::{Arc, Weak};
use std::thread;
use std::time::{Duration, Instant};

use redis_server::store::expiry::{Clock, ManualClock};
use redis_server::store::shared::SharedStore;
use redis_server::store::sweeper::Sweeper;

const INTERVAL: Duration = Duration::from_millis(10);

fn secs(n: u64) -> Duration {
    Duration::from_secs(n)
}

/// Polls `condition` until it holds. The sweep runs within milliseconds, so the five seconds are
/// only a safety net that turns a hang into a failure.
fn wait_until(what: &str, mut condition: impl FnMut() -> bool) {
    let deadline = Instant::now() + secs(5);
    while !condition() {
        assert!(Instant::now() < deadline, "timed out waiting for {what}");
        thread::sleep(Duration::from_millis(5));
    }
}

#[test]
fn sweep_removes_expired_keys() {
    let clock = ManualClock::new();
    let store = SharedStore::with_clock(clock.clone());
    store.set_ex(b"a".to_vec(), b"v".to_vec(), secs(5));
    store.set_ex(b"b".to_vec(), b"v".to_vec(), secs(5));
    store.set(b"plain".to_vec(), b"v".to_vec());
    let sweeper = Sweeper::start(store.clone(), INTERVAL);
    clock.advance(secs(5));
    wait_until("the sweep to remove two keys", || store.len() == 1);
    assert_eq!(store.get(b"plain"), Some(b"v".to_vec()));
    sweeper.stop();
}

#[test]
fn sweep_keeps_live_keys() {
    let clock = ManualClock::new();
    let store = SharedStore::with_clock(clock.clone());
    store.set_ex(b"dead".to_vec(), b"v".to_vec(), secs(5));
    store.set_ex(b"live".to_vec(), b"v".to_vec(), secs(100));
    store.set(b"plain".to_vec(), b"v".to_vec());
    let sweeper = Sweeper::start(store.clone(), INTERVAL);
    clock.advance(secs(5));
    wait_until("the sweep to remove the dead key", || store.len() == 2);
    // Give the sweep a few more rounds to remove something it should not.
    thread::sleep(Duration::from_millis(50));
    assert_eq!(store.len(), 2);
    assert_eq!(store.get(b"live"), Some(b"v".to_vec()));
    assert_eq!(store.get(b"plain"), Some(b"v".to_vec()));
    sweeper.stop();
}

#[test]
fn sweep_with_a_zero_interval_still_works_and_stops() {
    let clock = ManualClock::new();
    let store = SharedStore::with_clock(clock.clone());
    store.set_ex(b"a".to_vec(), b"v".to_vec(), secs(5));
    let sweeper = Sweeper::start(store.clone(), Duration::ZERO);
    clock.advance(secs(5));
    wait_until("the sweep to remove the key", || store.is_empty());
    sweeper.stop();
}

/// A clock that lets the test see whether the store, and with it the sweep thread, is gone.
#[derive(Clone, Debug)]
struct Probe {
    clock: ManualClock,
    token: Arc<()>,
}

impl Clock for Probe {
    fn now(&self) -> Instant {
        self.clock.now()
    }
}

/// Runs a sweeper, ends it with `end`, and checks that it swept before and not after, and that its
/// thread has finished: the thread holds a clone of the store, so the store is only freed once the
/// thread is gone.
fn check_ends(end: impl FnOnce(Sweeper)) {
    let clock = ManualClock::new();
    let probe = Probe {
        clock: clock.clone(),
        token: Arc::new(()),
    };
    let alive: Weak<()> = Arc::downgrade(&probe.token);
    let store = SharedStore::with_clock(probe);

    store.set_ex(b"first".to_vec(), b"v".to_vec(), secs(10));
    let sweeper = Sweeper::start(store.clone(), INTERVAL);
    clock.advance(secs(10));
    wait_until("the sweep to run", || store.is_empty());

    end(sweeper);

    store.set_ex(b"late".to_vec(), b"v".to_vec(), secs(1));
    clock.advance(secs(1));
    thread::sleep(Duration::from_millis(100));
    assert_eq!(
        store.len(),
        1,
        "nothing may sweep after the sweeper has ended"
    );

    drop(store);
    assert!(
        alive.upgrade().is_none(),
        "the sweep thread still holds the store: end must wait for the thread"
    );
}

#[test]
fn sweep_stops_on_stop() {
    check_ends(Sweeper::stop);
}

#[test]
fn sweep_stops_on_drop() {
    check_ends(drop);
}
