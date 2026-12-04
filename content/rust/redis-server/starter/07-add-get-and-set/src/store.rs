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
        // TODO: insert the value into `self.values`.
        let _ = (key, value);
    }

    /// Returns a copy of the value of `key`, or `None` if the key does not exist.
    ///
    /// An empty value is a value: it is `Some(vec![])`, not `None`.
    pub fn get(&self, key: &[u8]) -> Option<Vec<u8>> {
        // TODO: look the key up and return a copy of the value. `Option::cloned` helps.
        let _ = key;
        None
    }

    /// Returns the number of keys.
    pub fn len(&self) -> usize {
        // TODO: return the number of entries in `self.values`.
        let _ = &self.values;
        0
    }

    /// Returns whether the store has no keys.
    pub fn is_empty(&self) -> bool {
        // TODO: return whether `self.values` has no entries.
        true
    }
}
