//! RESP (Redis serialization protocol) parsing. Lessons add code here.

use std::fmt;
use std::io;

pub mod bulk;
pub mod command;
pub mod write;

/// Why a piece of RESP input could not be parsed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ParseError {
    /// The input does not start with the type byte the parser expects.
    MissingPrefix,
    /// A line does not end with `\r\n`.
    MissingTerminator,
    /// A length is not a number, or is a negative number other than `-1`.
    InvalidLength,
    /// The input ends before the value does.
    Incomplete,
    /// Reading from a stream failed. Lesson 3 uses this.
    Io(io::ErrorKind),
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ParseError::MissingPrefix => write!(f, "missing type prefix"),
            ParseError::MissingTerminator => write!(f, "missing \\r\\n terminator"),
            ParseError::InvalidLength => write!(f, "invalid length"),
            ParseError::Incomplete => write!(f, "input ended early"),
            ParseError::Io(kind) => write!(f, "read failed: {kind}"),
        }
    }
}

impl std::error::Error for ParseError {}

/// Returns the text of a RESP simple string such as `+OK\r\n`.
///
/// The result borrows from `input`, so no bytes are copied.
pub fn parse_simple_string(input: &str) -> Result<&str, ParseError> {
    let rest = input.strip_prefix('+').ok_or(ParseError::MissingPrefix)?;
    let end = rest.find("\r\n").ok_or(ParseError::MissingTerminator)?;
    Ok(&rest[..end])
}
