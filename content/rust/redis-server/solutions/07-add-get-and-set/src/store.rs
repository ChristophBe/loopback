//! The data of the server.

use std::collections::HashMap;

pub mod shared;

/// An in-memory map from byte-string keys to byte-string values.
///
/// `set` takes `&mut self`, so the borrow checker lets only one caller change the store at a
/// time. To share it between threads, use `shared::SharedStore`.
#[derive(Debug, Default)]
pub struct Store {
    values: HashMap<Vec<u8>, Vec<u8>>,
}

impl Store {
    /// Creates an empty store.
    pub fn new() -> Store {
        Store::default()
    }

    /// Stores `value` under `key` and replaces an earlier value.
    ///
    /// The store owns its keys and values, so the caller hands them over as `Vec<u8>`.
    pub fn set(&mut self, key: Vec<u8>, value: Vec<u8>) {
        self.values.insert(key, value);
    }

    /// Returns a copy of the value of `key`, or `None` if the key does not exist.
    ///
    /// An empty value is a value: it is `Some(vec![])`, not `None`.
    pub fn get(&self, key: &[u8]) -> Option<Vec<u8>> {
        self.values.get(key).cloned()
    }

    /// Returns the number of keys.
    pub fn len(&self) -> usize {
        self.values.len()
    }

    /// Returns whether the store has no keys.
    pub fn is_empty(&self) -> bool {
        self.values.is_empty()
    }
}
