//! Commands: an array of bulk strings, such as `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n`.

use std::io::{self, BufRead, Read};

use super::ParseError;

/// The reader failed, so the parse failed. This lets `?` turn an `io::Error` into a `ParseError`.
impl From<io::Error> for ParseError {
    fn from(error: io::Error) -> Self {
        ParseError::Io(error.kind())
    }
}

/// Reads one command from `reader` and returns its arguments, or `None` at the end of the stream.
///
/// The arguments are owned `Vec<u8>` values, because the reader reuses its buffer and a
/// borrowed slice could not outlive the next read.
pub fn read_command<R: BufRead>(reader: &mut R) -> Result<Option<Vec<Vec<u8>>>, ParseError> {
    let Some(header) = read_line(reader)? else {
        return Ok(None);
    };
    let count = header.strip_prefix(b"*").ok_or(ParseError::MissingPrefix)?;
    let count = parse_length(count)?;
    let mut arguments = Vec::new();
    for _ in 0..count {
        arguments.push(read_bulk_string(reader)?);
    }
    Ok(Some(arguments))
}

fn read_bulk_string<R: BufRead>(reader: &mut R) -> Result<Vec<u8>, ParseError> {
    let header = read_line(reader)?.ok_or(ParseError::Incomplete)?;
    let length = header.strip_prefix(b"$").ok_or(ParseError::MissingPrefix)?;
    let length = parse_length(length)?;
    // `take` caps the read, and `read_to_end` grows the buffer as bytes arrive, so a huge
    // announced length cannot make us allocate memory the sender never delivers.
    let wanted = (length as u64).saturating_add(2);
    let mut data = Vec::new();
    reader.take(wanted).read_to_end(&mut data)?;
    if (data.len() as u64) < wanted {
        return Err(ParseError::Incomplete);
    }
    if !data.ends_with(b"\r\n") {
        return Err(ParseError::MissingTerminator);
    }
    data.truncate(length);
    Ok(data)
}

/// The longest header line (`*<count>` or `$<length>`) we accept.
const MAX_LINE: u64 = 64;

/// Reads one line and returns it without the `\r\n`, or `None` at the end of the stream.
fn read_line<R: BufRead>(reader: &mut R) -> Result<Option<Vec<u8>>, ParseError> {
    let mut line = Vec::new();
    // `take` stops a client that never sends a newline from growing the buffer.
    if reader.take(MAX_LINE).read_until(b'\n', &mut line)? == 0 {
        return Ok(None);
    }
    if !line.ends_with(b"\r\n") {
        return Err(ParseError::MissingTerminator);
    }
    line.truncate(line.len() - 2);
    Ok(Some(line))
}

fn parse_length(digits: &[u8]) -> Result<usize, ParseError> {
    std::str::from_utf8(digits)
        .ok()
        .and_then(|text| text.parse().ok())
        .ok_or(ParseError::InvalidLength)
}
