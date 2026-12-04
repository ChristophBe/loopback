//! The data of the server.

use std::collections::HashMap;
use std::time::Instant;

pub mod expiry;
pub mod shared;
pub mod sweeper;

use expiry::{Clock, SystemClock};

/// An in-memory map from byte-string keys to byte-string values. A key can have a deadline.
///
/// `set` takes `&mut self`, so the borrow checker lets only one caller change the store at a
/// time. To share it between threads, use `shared::SharedStore`.
#[derive(Debug)]
pub struct Store {
    values: HashMap<Vec<u8>, Entry>,
    clock: Box<dyn Clock>,
}

/// A value and the time from which it no longer exists. Only keys that expire have a deadline.
#[derive(Debug)]
struct Entry {
    value: Vec<u8>,
    deadline: Option<Instant>,
}

impl Store {
    /// Creates an empty store that reads the time from the system clock.
    pub fn new() -> Store {
        Store::with_clock(SystemClock)
    }

    /// Stores `value` under `key` and replaces an earlier value and its deadline.
    ///
    /// The store owns its keys and values, so the caller hands them over as `Vec<u8>`.
    pub fn set(&mut self, key: Vec<u8>, value: Vec<u8>) {
        let entry = Entry {
            value,
            deadline: None,
        };
        self.values.insert(key, entry);
    }

    /// Returns a copy of the value of `key`, or `None` if the key does not exist.
    ///
    /// An empty value is a value: it is `Some(vec![])`, not `None`. A key whose deadline has
    /// passed does not exist.
    pub fn get(&self, key: &[u8]) -> Option<Vec<u8>> {
        let entry = self.values.get(key)?;
        if entry.is_expired(self.clock.now()) {
            return None;
        }
        Some(entry.value.clone())
    }

    /// Returns the number of keys, including expired keys that nobody has removed yet.
    pub fn len(&self) -> usize {
        self.values.len()
    }

    /// Removes every key whose deadline has passed and returns how many it removed.
    pub fn remove_expired(&mut self) -> usize {
        let now = self.clock.now();
        let before = self.values.len();
        self.values.retain(|_, entry| !entry.is_expired(now));
        before - self.values.len()
    }

    /// Returns whether the store has no keys.
    pub fn is_empty(&self) -> bool {
        self.values.is_empty()
    }
}

impl Default for Store {
    fn default() -> Self {
        Store::new()
    }
}
