use redis_server::resp::write::Reply;
use redis_server::server::dispatch::Dispatcher;
use redis_server::server::kv;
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

fn setup() -> (Dispatcher, SharedStore) {
    let store = SharedStore::new();
    let mut dispatcher = Dispatcher::new();
    kv::register(&mut dispatcher, store.clone());
    (dispatcher, store)
}

/// Asserts that `reply` is a short one-line error with `wrong number of arguments`.
fn assert_wrong_arg_count(reply: &Reply) {
    let Reply::Error(text) = reply else {
        panic!("want an error reply, got {reply:?}");
    };
    assert!(text.starts_with("ERR "), "error = {text:?}");
    assert!(
        text.contains("wrong number of arguments"),
        "error = {text:?}"
    );
    assert!(!text.contains(['\r', '\n']), "error = {text:?}");
}

#[test]
fn get_command() {
    let (dispatcher, store) = setup();
    store.set(b"k".to_vec(), b"v".to_vec());
    store.set(b"empty".to_vec(), Vec::new());
    assert_eq!(dispatcher.dispatch(&args(&["GET", "k"])), bulk("v"));
    assert_eq!(dispatcher.dispatch(&args(&["get", "k"])), bulk("v"));
    assert_eq!(dispatcher.dispatch(&args(&["GET", "empty"])), bulk(""));
    assert_eq!(dispatcher.dispatch(&args(&["GET", "missing"])), Reply::Null);
    for case in [args(&["GET"]), args(&["GET", "a", "b"])] {
        assert_wrong_arg_count(&dispatcher.dispatch(&case));
    }
}

#[test]
fn set_command() {
    let (dispatcher, store) = setup();
    assert_eq!(dispatcher.dispatch(&args(&["SET", "k", "v"])), ok());
    assert_eq!(store.get(b"k"), Some(b"v".to_vec()));
    assert_eq!(dispatcher.dispatch(&args(&["sEt", "k", "w"])), ok());
    assert_eq!(dispatcher.dispatch(&args(&["GET", "k"])), bulk("w"));
    assert_eq!(dispatcher.dispatch(&args(&["SET", "e", ""])), ok());
    assert_eq!(dispatcher.dispatch(&args(&["GET", "e"])), bulk(""));
    for case in [args(&["SET"]), args(&["SET", "k"])] {
        assert_wrong_arg_count(&dispatcher.dispatch(&case));
    }
    assert_eq!(store.len(), 2, "a rejected SET must not change the store");
}

#[test]
fn kv_keeps_the_other_commands() {
    let (dispatcher, _store) = setup();
    assert_eq!(
        dispatcher.dispatch(&args(&["PING"])),
        Reply::Simple("PONG".to_string())
    );
    assert_eq!(dispatcher.dispatch(&args(&["ECHO", "hey"])), bulk("hey"));
    let Reply::Error(text) = dispatcher.dispatch(&args(&["DEL", "k"])) else {
        panic!("want an error reply");
    };
    assert!(text.starts_with("ERR "), "error = {text:?}");
}
