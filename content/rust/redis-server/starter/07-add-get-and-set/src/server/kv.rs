//! The `GET` and `SET` commands.

use super::dispatch::Dispatcher;
use crate::store::shared::SharedStore;

/// Adds `GET` and `SET` to `dispatcher`. Both commands read and write `store`.
///
/// Each closure captures its own clone of the handle, and `move` hands the clone to the closure.
pub fn register(dispatcher: &mut Dispatcher, store: SharedStore) {
    // TODO: register `GET` (one argument: `Reply::Bulk` with the value, or `Reply::Null` for a
    // missing key) and `SET` (two arguments: store them and reply `Reply::Simple("OK")`).
    // Call `wrong_arg_count` for any other number of arguments.
    let _ = (dispatcher, store);
}
