use std::time::Duration;

use redis_server::resp::write::Reply;
use redis_server::server::dispatch::Dispatcher;
use redis_server::server::kv;
use redis_server::store::expiry::ManualClock;
use redis_server::store::shared::SharedStore;

fn args(items: &[&str]) -> Vec<Vec<u8>> {
    items.iter().map(|item| item.as_bytes().to_vec()).collect()
}

fn bulk(text: &str) -> Reply {
    Reply::Bulk(text.as_bytes().to_vec())
}

fn ok() -> Reply {
    Reply::Simple("OK".to_string())
}

fn setup() -> (Dispatcher, ManualClock) {
    let clock = ManualClock::new();
    let store = SharedStore::with_clock(clock.clone());
    let mut dispatcher = Dispatcher::new();
    kv::register(&mut dispatcher, store);
    (dispatcher, clock)
}

/// Returns the text of a one-line error reply that starts with `ERR ` and does not contain `arg`.
fn error_text<'a>(reply: &'a Reply, arg: &str) -> &'a str {
    let Reply::Error(text) = reply else {
        panic!("want an error reply, got {reply:?}");
    };
    assert!(text.starts_with("ERR "), "error = {text:?}");
    assert!(!text.contains(['\r', '\n']), "error = {text:?}");
    assert!(
        arg.is_empty() || !text.contains(arg),
        "the error repeats the argument: {text:?}"
    );
    text
}

#[test]
fn set_command_with_ex() {
    let (dispatcher, clock) = setup();
    assert_eq!(
        dispatcher.dispatch(&args(&["SET", "k", "v", "EX", "10"])),
        ok()
    );
    assert_eq!(dispatcher.dispatch(&args(&["GET", "k"])), bulk("v"));
    clock.advance(Duration::from_secs(9));
    assert_eq!(dispatcher.dispatch(&args(&["GET", "k"])), bulk("v"));
    clock.advance(Duration::from_secs(1));
    assert_eq!(dispatcher.dispatch(&args(&["GET", "k"])), Reply::Null);

    assert_eq!(
        dispatcher.dispatch(&args(&["set", "j", "v", "ex", "1"])),
        ok()
    );
    clock.advance(Duration::from_secs(1));
    assert_eq!(dispatcher.dispatch(&args(&["GET", "j"])), Reply::Null);
}

#[test]
fn set_command_without_ex_clears_the_ttl() {
    let (dispatcher, clock) = setup();
    dispatcher.dispatch(&args(&["SET", "k", "v", "EX", "10"]));
    assert_eq!(dispatcher.dispatch(&args(&["GET", "k"])), bulk("v"));
    assert_eq!(dispatcher.dispatch(&args(&["SET", "k", "w"])), ok());
    clock.advance(Duration::from_secs(60));
    assert_eq!(dispatcher.dispatch(&args(&["GET", "k"])), bulk("w"));
}

#[test]
fn set_ex_invalid_seconds() {
    let (dispatcher, _clock) = setup();
    dispatcher.dispatch(&args(&["SET", "k", "old"]));
    for seconds in [
        "0",
        "-1",
        "abc",
        "",
        "1.5",
        "10s",
        "9223372036854775807",
        "18446744073709551615",
        "99999999999999999999999",
    ] {
        let reply = dispatcher.dispatch(&args(&["SET", "k", "new", "EX", seconds]));
        let text = error_text(&reply, seconds);
        assert!(
            text.contains("invalid expire time"),
            "seconds = {seconds:?}, error = {text:?}"
        );
    }
    assert_eq!(
        dispatcher.dispatch(&args(&["GET", "k"])),
        bulk("old"),
        "a rejected SET must not change the value"
    );
}

#[test]
fn set_with_another_shape_is_a_syntax_error() {
    let (dispatcher, _clock) = setup();
    for case in [
        args(&["SET", "k", "v", "PX", "10"]),
        args(&["SET", "k", "v", "EX"]),
        args(&["SET", "k", "v", "EX", "1", "2"]),
        args(&["SET", "k", "v", "NX", "EX", "5"]),
    ] {
        let reply = dispatcher.dispatch(&case);
        let text = error_text(&reply, "");
        assert!(text.contains("syntax error"), "error = {text:?}");
    }
}
