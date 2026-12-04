//! Deadlines for keys, and the clock that decides when they pass.

use std::fmt::Debug;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::{Entry, Store};

/// A source of time. The store asks it instead of calling `Instant::now`, so a test can move the
/// time by hand and never has to sleep.
pub trait Clock: Debug + Send + Sync {
    /// Returns the current time.
    fn now(&self) -> Instant;
}

/// The real time.
#[derive(Clone, Copy, Debug)]
pub struct SystemClock;

impl Clock for SystemClock {
    fn now(&self) -> Instant {
        Instant::now()
    }
}

/// A clock that only moves when `advance` is called. Clones share the same time.
#[derive(Clone, Debug)]
pub struct ManualClock {
    start: Instant,
    elapsed: Arc<Mutex<Duration>>,
}

impl ManualClock {
    /// Creates a clock that starts at the current time and then stands still.
    pub fn new() -> ManualClock {
        ManualClock {
            start: Instant::now(),
            elapsed: Arc::new(Mutex::new(Duration::ZERO)),
        }
    }

    /// Moves the clock, and every clone of it, forward by `by`.
    pub fn advance(&self, by: Duration) {
        *self.elapsed.lock().expect("clock lock poisoned") += by;
    }
}

impl Default for ManualClock {
    fn default() -> Self {
        ManualClock::new()
    }
}

impl Clock for ManualClock {
    fn now(&self) -> Instant {
        self.start + *self.elapsed.lock().expect("clock lock poisoned")
    }
}

impl Entry {
    /// A key is expired when the time is at or after its deadline. A key without one never is.
    pub(super) fn is_expired(&self, now: Instant) -> bool {
        // TODO: return true when the entry has a deadline and `now` is at or after it.
        let _ = (&self.deadline, now);
        false
    }
}

impl Store {
    /// Creates an empty store that reads the time from `clock`.
    pub fn with_clock(clock: impl Clock + 'static) -> Store {
        Store {
            values: Default::default(),
            clock: Box::new(clock),
        }
    }

    /// Stores `value` under `key` like `set`, and lets the key expire after `ttl`.
    ///
    /// A `ttl` of zero expires the key at once. A `ttl` so large that the deadline does not fit
    /// into an `Instant` never expires.
    pub fn set_ex(&mut self, key: Vec<u8>, value: Vec<u8>, ttl: Duration) {
        // TODO: add `ttl` to `self.clock.now()` with `checked_add` (it returns `None` instead of
        // panicking on overflow) and insert an `Entry` with that deadline.
        let _ = (key, value, ttl);
    }
}
