//! The `GET` and `SET` commands.

use std::time::Duration;

use super::dispatch::{wrong_arg_count, Dispatcher};
use crate::resp::write::Reply;
use crate::store::shared::SharedStore;

/// The largest `EX` value in seconds. A larger one would overflow a `Duration` of nanoseconds.
const MAX_EXPIRY_SECONDS: u64 = i64::MAX as u64 / 1_000_000_000;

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
    dispatcher.register("SET", move |args| match args {
        [_, key, value] => {
            store.set(key.clone(), value.clone());
            ok()
        }
        [_, key, value, option, seconds] if option.eq_ignore_ascii_case(b"EX") => {
            match parse_seconds(seconds) {
                Some(seconds) => {
                    store.set_ex(key.clone(), value.clone(), Duration::from_secs(seconds));
                    ok()
                }
                None => Reply::Error("ERR invalid expire time in 'set' command".to_string()),
            }
        }
        [_, _, _, ..] => Reply::Error("ERR syntax error".to_string()),
        _ => wrong_arg_count("set"),
    });
}

fn ok() -> Reply {
    Reply::Simple("OK".to_string())
}

/// Parses a whole number of seconds from 1 to `MAX_EXPIRY_SECONDS`.
///
/// `str::parse` turns text into a number and returns an error for anything else, such as `1.5`,
/// an empty string or a number that is too large. Here the error becomes `None`.
fn parse_seconds(text: &[u8]) -> Option<u64> {
    let seconds = std::str::from_utf8(text).ok()?.parse::<u64>().ok()?;
    (1..=MAX_EXPIRY_SECONDS)
        .contains(&seconds)
        .then_some(seconds)
}
