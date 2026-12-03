//! Bulk strings: `$5\r\nhello\r\n`, and the null bulk string `$-1\r\n`.

use super::ParseError;

/// Parses one RESP bulk string from the start of `input`.
///
/// Returns `Ok(None)` for the null bulk string `$-1\r\n` and `Ok(Some(data))` otherwise.
/// The data may hold any bytes, including `\r\n`, because the length says where it ends.
pub fn parse_bulk_string(input: &[u8]) -> Result<Option<&[u8]>, ParseError> {
    let rest = input.strip_prefix(b"$").ok_or(ParseError::MissingPrefix)?;
    let line_end = find_crlf(rest).ok_or(ParseError::MissingTerminator)?;
    let (length, rest) = (&rest[..line_end], &rest[line_end + 2..]);
    if length == b"-1" {
        return Ok(None);
    }
    let length: usize = std::str::from_utf8(length)
        .ok()
        .and_then(|text| text.parse().ok())
        .ok_or(ParseError::InvalidLength)?;
    // `get` returns `None` instead of panicking when the data is shorter than announced.
    let data = rest.get(..length).ok_or(ParseError::Incomplete)?;
    let after = &rest[length..];
    if after.len() < 2 {
        return Err(ParseError::Incomplete);
    }
    if !after.starts_with(b"\r\n") {
        return Err(ParseError::MissingTerminator);
    }
    Ok(Some(data))
}

fn find_crlf(bytes: &[u8]) -> Option<usize> {
    bytes.windows(2).position(|pair| pair == b"\r\n")
}
