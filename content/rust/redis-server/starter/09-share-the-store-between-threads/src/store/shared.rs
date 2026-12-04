//! A store that many threads can use at once.

use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use super::expiry::Clock;
use super::Store;

/// A cloneable handle to one `Store` that every connection thread can hold.
///
/// `Arc` lets the threads share the store, and `Mutex` lets one thread at a time use it. Without
/// the `Mutex` the compiler rejects this type: a `Store` that several threads change is a data race.
///
// TODO: replace the `Mutex` with an `RwLock`, so that reads run together. Add `read()` and
// `write()` helpers like `lock()` below, and decide what a poisoned lock should do.
#[derive(Clone, Debug, Default)]
pub struct SharedStore {
    inner: Arc<Mutex<Store>>,
}

impl SharedStore {
    /// Creates a handle to a new, empty store that reads the system clock.
    pub fn new() -> SharedStore {
        SharedStore::default()
    }

    /// Creates a handle to a new, empty store that reads the time from `clock`.
    pub fn with_clock(clock: impl Clock + 'static) -> SharedStore {
        SharedStore {
            inner: Arc::new(Mutex::new(Store::with_clock(clock))),
        }
    }

    /// Stores `value` under `key` and replaces an earlier value and its deadline.
    pub fn set(&self, key: Vec<u8>, value: Vec<u8>) {
        self.lock().set(key, value);
    }

    /// Stores `value` under `key` and lets the key expire after `ttl`.
    pub fn set_ex(&self, key: Vec<u8>, value: Vec<u8>, ttl: Duration) {
        self.lock().set_ex(key, value, ttl);
    }

    /// Returns a copy of the value of `key`, or `None` if the key does not exist.
    ///
    /// It returns an owned `Vec<u8>` because a reference could not outlive the lock guard.
    pub fn get(&self, key: &[u8]) -> Option<Vec<u8>> {
        self.lock().get(key)
    }

    /// Returns the number of keys, including expired keys that nobody has removed yet.
    pub fn len(&self) -> usize {
        self.lock().len()
    }

    /// Returns whether the store has no keys.
    pub fn is_empty(&self) -> bool {
        self.lock().is_empty()
    }

    /// Takes the lock. The guard unlocks when it goes out of scope.
    ///
    /// A thread that panics while it holds the lock poisons it, and `lock` returns an error from
    /// then on. This lesson lets the panic spread with `expect`. Lesson 9 decides what to do instead.
    fn lock(&self) -> MutexGuard<'_, Store> {
        self.inner.lock().expect("store lock poisoned")
    }
}
