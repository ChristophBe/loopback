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

// TODO: implement `Clock` for `SystemClock`: `now` returns `Instant::now()`. `Store::new` uses it.

/// A clock that only moves when `advance` is called. Clones share the same time.
#[derive(Clone, Debug)]
pub struct ManualClock {
    start: Instant,
    elapsed: Arc<Mutex<Duration>>,
}

// TODO: give `ManualClock` its behaviour for the tests.
//   - `ManualClock::new()` starts at `Instant::now()` with zero elapsed time.
//   - `advance(&self, by: Duration)` adds `by` to the elapsed time behind the lock.
//   - `Clock::now` returns `start` plus the elapsed time.
// `Default` below already calls `new`, so it compiles once `new` exists.

impl Default for ManualClock {
    fn default() -> Self {
        ManualClock::new()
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
        // TODO: build a `Store` with an empty map and the clock boxed: `Box::new(clock)`.
        // `impl Clock + 'static` accepts any owned clock, and `Store::new` calls this.
        todo!("create a store with the clock")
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
