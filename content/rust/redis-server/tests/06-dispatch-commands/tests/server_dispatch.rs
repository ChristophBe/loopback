use redis_server::resp::write::Reply;
use redis_server::server::dispatch::Dispatcher;

fn args(items: &[&str]) -> Vec<Vec<u8>> {
    items.iter().map(|item| item.as_bytes().to_vec()).collect()
}

fn bulk(text: &str) -> Reply {
    Reply::Bulk(text.as_bytes().to_vec())
}

/// Asserts that `reply` is a short error on one line that starts with `ERR `.
fn assert_one_line_error(reply: &Reply) -> &str {
    let Reply::Error(text) = reply else {
        panic!("want an error reply, got {reply:?}");
    };
    assert!(text.starts_with("ERR "), "error = {text:?}");
    assert!(!text.contains(['\r', '\n']), "error = {text:?}");
    assert!(text.len() < 100, "the error has {} bytes", text.len());
    text
}

#[test]
fn dispatch_ping() {
    let dispatcher = Dispatcher::new();
    assert_eq!(
        dispatcher.dispatch(&args(&["PING"])),
        Reply::Simple("PONG".to_string())
    );
}

#[test]
fn dispatch_echo() {
    let dispatcher = Dispatcher::new();
    assert_eq!(dispatcher.dispatch(&args(&["ECHO", "hey"])), bulk("hey"));
    assert_eq!(dispatcher.dispatch(&args(&["ECHO", ""])), bulk(""));
    assert_eq!(
        dispatcher.dispatch(&args(&["ECHO", "a\r\nb"])),
        bulk("a\r\nb")
    );
}

#[test]
fn dispatch_lowercase() {
    let dispatcher = Dispatcher::new();
    assert_eq!(
        dispatcher.dispatch(&args(&["ping"])),
        Reply::Simple("PONG".to_string())
    );
    assert_eq!(dispatcher.dispatch(&args(&["eChO", "hey"])), bulk("hey"));
}

#[test]
fn dispatch_unknown_command() {
    let dispatcher = Dispatcher::new();
    let long_name = "x".repeat(1 << 20);
    let cases = [
        args(&["NOPE"]),
        args(&["NOPE", "a"]),
        args(&["no\r\npe"]),
        args(&[&long_name]),
        args(&[]),
    ];
    for case in cases {
        assert_one_line_error(&dispatcher.dispatch(&case));
    }
}

#[test]
fn dispatch_wrong_arg_count() {
    let dispatcher = Dispatcher::new();
    for case in [
        args(&["ECHO"]),
        args(&["ECHO", "a", "b"]),
        args(&["PING", "x"]),
    ] {
        let reply = dispatcher.dispatch(&case);
        let text = assert_one_line_error(&reply);
        assert!(
            text.contains("wrong number of arguments"),
            "error = {text:?}"
        );
    }
}

#[test]
fn dispatch_registered_command_keeps_its_state() {
    let mut dispatcher = Dispatcher::new();
    let greeting = "hello".to_string();
    dispatcher.register("Greet", move |_| Reply::Bulk(greeting.clone().into_bytes()));
    let handler = dispatcher.handler();
    assert_eq!(handler(&args(&["GREET"])), bulk("hello"));
    assert_eq!(handler(&args(&["greet"])), bulk("hello"));
    assert_eq!(handler(&args(&["PING"])), Reply::Simple("PONG".to_string()));
}
