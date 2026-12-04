//! A store that many threads can use at once.

use std::sync::{Arc, PoisonError, RwLock, RwLockReadGuard, RwLockWriteGuard};
use std::time::Duration;

use super::expiry::Clock;
use super::Store;

/// A cloneable handle to one `Store` that every connection thread can hold.
///
/// `Arc` lets the threads share the store, and `RwLock` lets any number of threads read it at
/// once or one thread write it. Reads are the common case for a cache, so they should not wait for
/// each other.
#[derive(Clone, Debug, Default)]
pub struct SharedStore {
    inner: Arc<RwLock<Store>>,
}

impl SharedStore {
    /// Creates a handle to a new, empty store that reads the system clock.
    pub fn new() -> SharedStore {
        SharedStore::default()
    }

    /// Creates a handle to a new, empty store that reads the time from `clock`.
    pub fn with_clock(clock: impl Clock + 'static) -> SharedStore {
        SharedStore {
            inner: Arc::new(RwLock::new(Store::with_clock(clock))),
        }
    }

    /// Stores `value` under `key` and replaces an earlier value and its deadline.
    pub fn set(&self, key: Vec<u8>, value: Vec<u8>) {
        self.write().set(key, value);
    }

    /// Stores `value` under `key` and lets the key expire after `ttl`.
    pub fn set_ex(&self, key: Vec<u8>, value: Vec<u8>, ttl: Duration) {
        self.write().set_ex(key, value, ttl);
    }

    /// Returns a copy of the value of `key`, or `None` if the key does not exist.
    ///
    /// It only reads, so it takes the read lock and runs together with other reads.
    pub fn get(&self, key: &[u8]) -> Option<Vec<u8>> {
        self.read().get(key)
    }

    /// Returns the number of keys, including expired keys that nobody has removed yet.
    pub fn len(&self) -> usize {
        self.read().len()
    }

    /// Returns whether the store has no keys.
    pub fn is_empty(&self) -> bool {
        self.read().is_empty()
    }

    /// Removes every key whose deadline has passed and returns how many it removed.
    ///
    /// It holds the write lock for the whole scan, so every command waits for it, and the clock
    /// runs under that lock.
    pub fn remove_expired(&self) -> usize {
        self.write().remove_expired()
    }

    /// Takes the read lock. Any number of readers can hold it at the same time.
    fn read(&self) -> RwLockReadGuard<'_, Store> {
        self.inner.read().unwrap_or_else(PoisonError::into_inner)
    }

    /// Takes the write lock. Only one writer can hold it, and no reader at the same time.
    fn write(&self) -> RwLockWriteGuard<'_, Store> {
        self.inner.write().unwrap_or_else(PoisonError::into_inner)
    }
}
