//! The `GET` and `SET` commands.

use super::dispatch::{wrong_arg_count, Dispatcher};
use crate::resp::write::Reply;
use crate::store::shared::SharedStore;

/// Adds `GET` and `SET` to `dispatcher`. Both commands read and write `store`.
///
/// Each closure captures its own clone of the handle, and `move` hands the clone to the closure.
pub fn register(dispatcher: &mut Dispatcher, store: SharedStore) {
    let reader = store.clone();
    dispatcher.register("GET", move |args| match args {
        [_, key] => match reader.get(key) {
            Some(value) => Reply::Bulk(value),
            None => Reply::Null,
        },
        _ => wrong_arg_count("get"),
    });
    // TODO: accept `SET key value EX seconds` too. `EX` is case-insensitive. Parse `seconds` with
    // `str::parse::<u64>` and accept 1 to `i64::MAX / 1_000_000_000`, then call `store.set_ex`.
    // Reply `ERR invalid expire time in 'set' command` for any other number, and `ERR syntax error`
    // for any other shape with more than two arguments. Do not copy the arguments into an error.
    dispatcher.register("SET", move |args| match args {
        [_, key, value] => {
            store.set(key.clone(), value.clone());
            Reply::Simple("OK".to_string())
        }
        _ => wrong_arg_count("set"),
    });
}
