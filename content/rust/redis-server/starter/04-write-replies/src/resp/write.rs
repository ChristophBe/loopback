//! Replies: the bytes the server writes back, one RESP value each.

use std::io::{self, Write};

/// One reply of the server. The enum says what to answer, `write_reply` says how it is encoded.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Reply {
    /// A short text without line breaks, such as `OK`. Encoded as `+OK\r\n`.
    Simple(String),
    /// An error message without line breaks. Encoded as `-ERR message\r\n`.
    Error(String),
    /// A number. Encoded as `:42\r\n`.
    Integer(i64),
    /// Binary-safe data. Encoded as `$5\r\nhello\r\n`.
    Bulk(Vec<u8>),
    /// A missing value. Encoded as the null bulk string `$-1\r\n`.
    Null,
}

/// Writes `reply` to `writer`.
pub fn write_reply<W: Write>(writer: &mut W, reply: &Reply) -> io::Result<()> {
    // TODO: build the bytes of the reply, then write them with one `write_all`.
    // Reject a `\r` or `\n` in a simple string or an error with `ErrorKind::InvalidInput`.
    let _ = (writer, reply);
    Err(io::Error::other("not implemented"))
}
