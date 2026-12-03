---
id: rust-redis-02-parse-bulk-string
type: lesson
language: rust
project: redis-server
order: 2
title: Parse a bulk string
minutes: 5
xp: 50
ownedFiles:
  - src/resp.rs
  - src/resp/bulk.rs
  - tests/resp_bulk_string.rs
referenceSolution: solutions/02-parse-bulk-string
starterFiles: starter/02-parse-bulk-string
testFiles: tests/02-parse-bulk-string
hints:
  - 'A bulk string is `$`, a length, `\r\n`, that many bytes of data and `\r\n`. The length says where the data ends, so do not search the data for `\r\n`.'
  - 'The length is ASCII digits. Turn the bytes into text with `std::str::from_utf8`, then parse the text with `str::parse::<usize>()`. The length `-1` is the null bulk string and returns `Ok(None)`.'
  - 'Use `rest.get(..length)` to take the data. It returns `None` instead of panicking when the input is shorter than announced. Then check that `\r\n` follows.'
failureExplanations:
  parse_bulk_string: 'For `$5\r\nhello\r\n` the function must return `Ok(Some(b"hello"))`: exactly the number of bytes the length announces.'
  parse_bulk_string_with_crlf_inside: 'The data `he\r\nllo!` holds a `\r\n`. Take as many bytes as the length says and do not stop at the first `\r\n` in the data.'
  parse_bulk_string_null: 'The null bulk string `$-1\r\n` means there is no value. Return `Ok(None)` before you try to parse `-1` as a `usize`, which fails.'
  parse_bulk_string_invalid_length: 'The length `abc` is not a number. Return `Err(ParseError::InvalidLength)`.'
  parse_bulk_string_length_longer_than_data: 'The length says 50 bytes but only a few follow. Use `get(..length)` and return `Err(ParseError::Incomplete)`. Slicing directly would panic.'
  parse_bulk_string_missing_terminator: 'The data is not followed by `\r\n`. Return `Err(ParseError::MissingTerminator)`.'
  parse_bulk_string_short_data: 'The length says 5 bytes but fewer arrived. Return `Err(ParseError::Incomplete)` and do not slice past the end of the input, which would panic.'
---

## Objective

Parse a length-prefixed bulk string from bytes, including the null bulk string `$-1\r\n`, which returns `None`.

## Instructions

A bulk string carries data of any kind, such as a key or a value. It starts with `$` and the length in bytes, then `\r\n`, the data and a closing `\r\n`: `$5\r\nhello\r\n` carries the five bytes `hello`. The null bulk string `$-1\r\n` stands for a value that does not exist.

Open `src/resp/bulk.rs`. The `mod bulk;` line in `src/resp.rs` is there already. Implement `parse_bulk_string`:

- For `$5\r\nhello\r\n` return `Ok(Some(b"hello"))`.
- For `$-1\r\n` return `Ok(None)`.
- For input that does not start with `$` return `Err(ParseError::MissingPrefix)`.
- For a length that is not a number return `Err(ParseError::InvalidLength)`.
- For data shorter than the length return `Err(ParseError::Incomplete)`.
- For data that is not followed by `\r\n` return `Err(ParseError::MissingTerminator)`.

Run `cargo test` to check your work. The tests of lesson 1 run too.

### Option for a missing value

`Option<T>` is `Some(value)` or `None`. The function returns `Result<Option<&[u8]>, ParseError>`: the outer `Result` says whether the input was valid, and the inner `Option` says whether a value is there. A null bulk string is valid input without a value, so it is `Ok(None)` and not an error.

### Trade-off

A length prefix makes the value binary-safe, because the data may contain `\r\n`. So the parser works on `&[u8]` and not on `&str`, which would reject bytes that are not UTF-8. The price is trust: the parser has to believe the length and check it against the data it has, or it reads past the end.
