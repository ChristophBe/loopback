//! Bulk strings: `$5\r\nhello\r\n`, and the null bulk string `$-1\r\n`.

use super::ParseError;

/// Parses one RESP bulk string from the start of `input`.
///
/// Returns `Ok(None)` for the null bulk string `$-1\r\n` and `Ok(Some(data))` otherwise.
pub fn parse_bulk_string(input: &[u8]) -> Result<Option<&[u8]>, ParseError> {
    // TODO: read the length after `$`, then return exactly that many bytes of data.
    let _ = input;
    Err(ParseError::MissingPrefix)
}
