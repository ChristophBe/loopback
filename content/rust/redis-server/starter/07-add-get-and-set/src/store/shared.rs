//! A store that many threads can use at once.

use std::sync::{Arc, Mutex, MutexGuard};

use super::Store;

/// A cloneable handle to one `Store` that every connection thread can hold.
///
/// `Arc` lets the threads share the store, and `Mutex` lets one thread at a time use it. Without
/// the `Mutex` the compiler rejects this type: a `Store` that several threads change is a data race.
#[derive(Clone, Debug, Default)]
pub struct SharedStore {
    inner: Arc<Mutex<Store>>,
}

impl SharedStore {
    /// Creates a handle to a new, empty store.
    pub fn new() -> SharedStore {
        SharedStore::default()
    }

    /// Stores `value` under `key` and replaces an earlier value.
    pub fn set(&self, key: Vec<u8>, value: Vec<u8>) {
        // TODO: take the lock with `self.lock()` and call `Store::set`.
        let _ = (key, value);
    }

    /// Returns a copy of the value of `key`, or `None` if the key does not exist.
    ///
    /// It returns an owned `Vec<u8>` because a reference could not outlive the lock guard.
    pub fn get(&self, key: &[u8]) -> Option<Vec<u8>> {
        // TODO: take the lock and call `Store::get`.
        let _ = key;
        None
    }

    /// Returns the number of keys.
    pub fn len(&self) -> usize {
        // TODO: take the lock and call `Store::len`.
        0
    }

    /// Returns whether the store has no keys.
    pub fn is_empty(&self) -> bool {
        // TODO: take the lock and call `Store::is_empty`.
        true
    }

    /// Takes the lock. The guard unlocks when it goes out of scope.
    ///
    /// A thread that panics while it holds the lock poisons it, and `lock` returns an error from
    /// then on. This lesson lets the panic spread with `expect`. Lesson 9 decides what to do instead.
    #[allow(dead_code)]
    fn lock(&self) -> MutexGuard<'_, Store> {
        self.inner.lock().expect("store lock poisoned")
    }
}
