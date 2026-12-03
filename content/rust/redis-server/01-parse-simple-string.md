---
id: rust-redis-01-parse-simple-string
type: lesson
language: rust
project: redis-server
order: 1
title: Parse a simple string
minutes: 5
xp: 50
ownedFiles:
  - src/resp.rs
  - tests/resp_simple_string.rs
referenceSolution: solutions/01-parse-simple-string
starterFiles: starter/01-parse-simple-string
testFiles: tests/01-parse-simple-string
hints:
  - A simple string starts with `+` and ends with `\r\n`.
  - '`str::strip_prefix` returns an `Option`. `Option::ok_or` turns `None` into the error you choose.'
  - 'Strip the `+`, find the first `\r\n` with `str::find`, and return the text before it. Use `?` to return early on an error.'
failureExplanations:
  parse_simple_string: 'For `+OK\r\n` the function must return `Ok("OK")`: the text between the `+` and the first `\r\n`, without either of them.'
  parse_simple_string_missing_prefix: 'The input has no `+` prefix, so `parse_simple_string` must return `Err(ParseError::MissingPrefix)` instead of text.'
---

## Objective

Parse a RESP simple string into a `&str` and return a `ParseError` for input without the `+` prefix.

## Instructions

A Redis server and its clients talk RESP, the Redis serialization protocol. A simple string is the shortest reply: a `+`, some text and a `\r\n`. `+OK\r\n` carries the text `OK`.

Open `src/resp.rs`. The `ParseError` enum is there already. Implement `parse_simple_string`:

- For `+OK\r\n` return `Ok("OK")`.
- For input that does not start with `+` return `Err(ParseError::MissingPrefix)`.
- For input with no `\r\n` return `Err(ParseError::MissingTerminator)`.

Run `cargo test` to check your work.

### Result and the error enum

Rust has no exceptions. A function that can fail returns a `Result<T, E>`: either `Ok(value)` or `Err(error)`. `ParseError` is the `E` of every parser in this course, a plain enum with one variant per reason to fail. The caller has to look at the `Result` before it can use the value, so a failure cannot be forgotten. The `?` operator returns the error of a `Result` or `Option` early, and gives you the value otherwise.

### Borrowing the result

The function returns `&str`, a slice of the input and not a new `String`. The compiler ties the result to the input: with one reference parameter, the returned reference lives exactly as long as it. The result stays valid while `input` does, and no bytes are copied.

### Trade-off

RESP frames its data with a type byte and `\r\n` instead of a fixed header. A human can read it and `telnet` can talk to the server, at the price of scanning for the terminator. Returning `&str` borrowed from the input avoids a copy, at the price of tying the result to the lifetime of the input.
