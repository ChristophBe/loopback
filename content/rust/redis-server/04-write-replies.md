---
id: rust-redis-04-write-replies
type: lesson
language: rust
project: redis-server
order: 4
title: Write replies
minutes: 5
xp: 60
ownedFiles:
  - src/resp.rs
  - src/resp/write.rs
  - tests/resp_write.rs
referenceSolution: solutions/04-write-replies
starterFiles: starter/04-write-replies
testFiles: tests/04-write-replies
hints:
  - 'Each reply is a type byte, the data and `\r\n`: `+OK\r\n`, `-ERR ...\r\n`, `:42\r\n`, `$5\r\nhello\r\n`. Use `match reply { ... }` with one arm per variant.'
  - 'Build the whole reply in a `Vec<u8>` and call `writer.write_all(&bytes)` once. `write!(bytes, ":{number}\r\n")?` formats into a `Vec<u8>`, because `Vec<u8>` implements `Write`.'
  - 'A bulk string announces `data.len()` bytes, and its payload may contain `\r\n` or bytes that are not UTF-8. Simple strings and errors may not contain `\r` or `\n`: return `io::Error::new(io::ErrorKind::InvalidInput, "...")` for them, before you write anything.'
  - 'Return the result of `write_all` as it is, so `?` and the caller see the error of the writer.'
failureExplanations:
  write_simple_string: '`Reply::Simple("OK")` must be written as `+OK\r\n`: the `+`, the text and the closing `\r\n`.'
  write_simple_string_rejects_line_break: 'A `\r` or `\n` in a simple string or an error ends the line early, so a client would read the rest as a new reply. Return an error with `ErrorKind::InvalidInput` and write nothing.'
  write_error: '`Reply::Error("ERR unknown command")` must be written as `-ERR unknown command\r\n`. The error starts with `-` and the message is written as it is.'
  write_integer: 'An integer is `:`, the decimal number and `\r\n`. Negative numbers keep their `-`. Format the `i64` directly. Negating it yourself overflows for `i64::MIN`.'
  write_bulk_string: 'The length is the number of bytes of the payload, written in decimal after `$`. An empty value is `$0\r\n\r\n`, and the payload may contain `\r\n` or bytes that are not UTF-8.'
  write_null: 'A missing value is the null bulk string `$-1\r\n`, with no payload and no second `\r\n`.'
  write_returns_writer_error: 'When the writer fails, for example because the client closed the connection, return that error instead of dropping it. `write_all` returns it for you.'
---

## Objective

Write the four RESP reply types the server needs through a `Reply` enum: simple string, error, integer and bulk string, with the null bulk string for a missing value.

## Instructions

A `Reply` says what the server answers. Open `src/resp/write.rs`. The enum is given, and the `pub mod write;` line in `src/resp.rs` is there already. Implement `write_reply`, which writes one reply to anything that implements `Write`:

- `Reply::Simple("OK")` is written as `+OK\r\n`.
- `Reply::Error("ERR unknown command")` is written as `-ERR unknown command\r\n`.
- `Reply::Integer(42)` is written as `:42\r\n`.
- `Reply::Bulk(b"hello")` is written as `$5\r\nhello\r\n`. The payload may contain any bytes, including `\r\n`.
- `Reply::Null` is written as the null bulk string `$-1\r\n`.
- A simple string or error text that contains `\r` or `\n` is an error: write nothing and return an `io::Error` of kind `InvalidInput`.
- Return the error of the writer.

Run `cargo test` to check your work. The tests of lessons 1 to 3 run too, and your parsers stay in `src/resp/`.

### Traits as bounds, again

`W: Write` says that the writer can be anything that implements `Write`. In lesson 5 it is a `TcpStream`, and in the tests it is a `Vec<u8>`. `io::Result<()>` is `Result<(), io::Error>`: a write can fail, so the caller has to look at the result.

### An enum for what, a function for how

`Reply` has one variant per kind of answer, and each variant holds exactly the data that kind needs. The compiler makes you handle every variant in the `match`, so a new variant cannot be forgotten.

### Trade-off

Writing to anything that implements `Write` lets the server write straight to a `TcpStream` and the tests write to a `Vec<u8>`. The price is an `io::Result` that every caller has to handle. A `Reply` enum separates what to say from how it is encoded, at the price of one more type. Building the reply in memory first copies the payload once, so a very large value briefly needs twice the memory, and it keeps a reply from being half written when a check fails.
