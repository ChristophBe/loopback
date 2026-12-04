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
///
/// The reply is built in memory first and written with one `write_all`, so a failed check
/// writes nothing. A simple string or error that contains `\r` or `\n` is rejected with
/// `ErrorKind::InvalidInput`, because the client would read the rest as a new reply.
pub fn write_reply<W: Write>(writer: &mut W, reply: &Reply) -> io::Result<()> {
    let mut bytes = Vec::new();
    match reply {
        Reply::Simple(text) => push_line(&mut bytes, b'+', text)?,
        Reply::Error(text) => push_line(&mut bytes, b'-', text)?,
        Reply::Integer(number) => write!(bytes, ":{number}\r\n")?,
        Reply::Bulk(data) => {
            write!(bytes, "${}\r\n", data.len())?;
            bytes.extend_from_slice(data);
            bytes.extend_from_slice(b"\r\n");
        }
        Reply::Null => bytes.extend_from_slice(b"$-1\r\n"),
    }
    writer.write_all(&bytes)
}

fn push_line(bytes: &mut Vec<u8>, prefix: u8, text: &str) -> io::Result<()> {
    if text.contains(['\r', '\n']) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "a line break would end the reply early",
        ));
    }
    bytes.push(prefix);
    bytes.extend_from_slice(text.as_bytes());
    bytes.extend_from_slice(b"\r\n");
    Ok(())
}
