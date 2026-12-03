use redis_server::resp::{self, ParseError};

#[test]
fn parse_simple_string() {
    assert_eq!(resp::parse_simple_string("+OK\r\n"), Ok("OK"));
}

#[test]
fn parse_simple_string_missing_prefix() {
    assert_eq!(
        resp::parse_simple_string("OK\r\n"),
        Err(ParseError::MissingPrefix)
    );
}
