use redis_server::resp::bulk;
use redis_server::resp::ParseError;

#[test]
fn parse_bulk_string() {
    assert_eq!(
        bulk::parse_bulk_string(b"$5\r\nhello\r\n"),
        Ok(Some(&b"hello"[..]))
    );
}

#[test]
fn parse_bulk_string_with_crlf_inside() {
    assert_eq!(
        bulk::parse_bulk_string(b"$8\r\nhe\r\nllo!\r\n"),
        Ok(Some(&b"he\r\nllo!"[..]))
    );
}

#[test]
fn parse_bulk_string_null() {
    assert_eq!(bulk::parse_bulk_string(b"$-1\r\n"), Ok(None));
}

#[test]
fn parse_bulk_string_short_data() {
    assert_eq!(
        bulk::parse_bulk_string(b"$5\r\nhel\r\n"),
        Err(ParseError::Incomplete)
    );
}

#[test]
fn parse_bulk_string_invalid_length() {
    assert_eq!(
        bulk::parse_bulk_string(b"$abc\r\nhello\r\n"),
        Err(ParseError::InvalidLength)
    );
}

#[test]
fn parse_bulk_string_length_longer_than_data() {
    assert_eq!(
        bulk::parse_bulk_string(b"$50\r\nhi\r\n"),
        Err(ParseError::Incomplete)
    );
}

#[test]
fn parse_bulk_string_missing_terminator() {
    assert_eq!(
        bulk::parse_bulk_string(b"$5\r\nhelloXX"),
        Err(ParseError::MissingTerminator)
    );
}
