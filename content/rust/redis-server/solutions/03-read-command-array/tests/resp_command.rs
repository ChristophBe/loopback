use redis_server::resp::command;
use redis_server::resp::ParseError;

fn args(items: &[&str]) -> Vec<Vec<u8>> {
    items.iter().map(|item| item.as_bytes().to_vec()).collect()
}

#[test]
fn read_command() {
    let mut input: &[u8] = b"*2\r\n$3\r\nGET\r\n$1\r\nk\r\n";
    assert_eq!(
        command::read_command(&mut input),
        Ok(Some(args(&["GET", "k"])))
    );
}

#[test]
fn read_command_two_in_a_row() {
    let mut input: &[u8] = b"*1\r\n$4\r\nPING\r\n*2\r\n$4\r\nECHO\r\n$2\r\nhi\r\n";
    assert_eq!(command::read_command(&mut input), Ok(Some(args(&["PING"]))));
    assert_eq!(
        command::read_command(&mut input),
        Ok(Some(args(&["ECHO", "hi"])))
    );
    assert_eq!(command::read_command(&mut input), Ok(None));
}

#[test]
fn read_command_eof() {
    let mut input: &[u8] = b"";
    assert_eq!(command::read_command(&mut input), Ok(None));
}

#[test]
fn read_command_not_an_array() {
    let mut input: &[u8] = b"+OK\r\n";
    assert_eq!(
        command::read_command(&mut input),
        Err(ParseError::MissingPrefix)
    );
}

#[test]
fn read_command_truncated() {
    let mut input: &[u8] = b"*2\r\n$3\r\nGET\r\n";
    assert!(command::read_command(&mut input).is_err());
}

#[test]
fn read_command_huge_length() {
    let mut input: &[u8] = b"*1\r\n$18446744073709551615\r\nabc\r\n";
    assert!(command::read_command(&mut input).is_err());
}

#[test]
fn read_command_invalid_length() {
    let mut input: &[u8] = b"*x\r\n";
    assert_eq!(
        command::read_command(&mut input),
        Err(ParseError::InvalidLength)
    );
}
