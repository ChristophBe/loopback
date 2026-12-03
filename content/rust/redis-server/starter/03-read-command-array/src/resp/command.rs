//! Commands: an array of bulk strings, such as `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n`.

use std::io::BufRead;

use super::ParseError;

// TODO: implement `From<std::io::Error> for ParseError`, so `?` can turn a failed read into
// `ParseError::Io(error.kind())`.

/// Reads one command from `reader` and returns its arguments, or `None` at the end of the stream.
pub fn read_command<R: BufRead>(reader: &mut R) -> Result<Option<Vec<Vec<u8>>>, ParseError> {
    // TODO: read the `*<count>` line, then `count` bulk strings.
    let _ = reader;
    Err(ParseError::Incomplete)
}
