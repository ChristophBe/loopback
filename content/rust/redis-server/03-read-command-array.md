---
id: rust-redis-03-read-command-array
type: lesson
language: rust
project: redis-server
order: 3
title: Read a command array
minutes: 5
xp: 60
ownedFiles:
  - src/resp.rs
  - src/resp/command.rs
  - tests/resp_command.rs
referenceSolution: solutions/03-read-command-array
starterFiles: starter/03-read-command-array
testFiles: tests/03-read-command-array
hints:
  - 'A command is an array of bulk strings: `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n` is `GET k`. Read the `*2` line, then read two bulk strings.'
  - '`BufRead::read_until(b''\n'', &mut line)` reads one line and returns the number of bytes read. `0` means the stream has ended, and the function returns `Ok(None)`.'
  - 'Implement `From<std::io::Error> for ParseError` and `?` converts a failed read for you. Turn the digits into a number in a helper: `std::str::from_utf8` first, then `str::parse::<usize>()`, and map either failure to `ParseError::InvalidLength`.'
  - 'Read the data with `reader.take(length + 2).read_to_end(&mut data)`, then drop the closing `\r\n`. Use `saturating_add` for the `+ 2`, because a client can announce the largest `usize`.'
failureExplanations:
  read_command: 'For `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n` the function must return the two arguments `GET` and `k`, without the `*`, `$` and `\r\n` parts.'
  read_command_two_in_a_row: 'The reader must stop after the last byte of the first command, so the next call starts at the second command. Do not read more than one command, and return `Ok(None)` once the stream is empty.'
  read_command_eof: 'An empty stream is not an error. The client closed the connection, so return `Ok(None)`.'
  read_command_truncated: 'The input ends inside the command. Return an error and do not wait for or invent the missing bytes.'
  read_command_huge_length: 'The length is far larger than the data. Return an error without allocating that much memory or overflowing `length + 2`.'
  read_command_invalid_length: 'The count after `*` is not a number. Return `Err(ParseError::InvalidLength)`.'
  read_command_not_an_array: 'A command starts with `*`. Any other first byte must return `Err(ParseError::MissingPrefix)`.'
---

## Objective

Read one command, an array of bulk strings, from a `BufRead` and return its arguments as `Vec<Vec<u8>>`, or `None` at the end of the stream.

## Instructions

A client sends a command as an array of bulk strings. `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n` is an array of two elements, `GET` and `k`. The server reads from a connection, so the function reads from a stream and not from a slice, and one connection carries many commands.

Open `src/resp/command.rs`. The `mod command;` line in `src/resp.rs` is there already. Implement `read_command`:

- For the input above return `Ok(Some(vec![b"GET".to_vec(), b"k".to_vec()]))`.
- Read only one command. A second call reads the next one.
- At the end of the stream, before a command starts, return `Ok(None)`.
- For a first line that does not start with `*` return `Err(ParseError::MissingPrefix)`.
- For input that ends inside a command, or a length that is not a number, return an error.

Run `cargo test` to check your work. The tests of lessons 1 and 2 run too.

### Traits as bounds

`R: BufRead` says that the reader can be anything that implements the `BufRead` trait: a file, a `BufReader` around a network connection, or a `&[u8]` in a test. The function does not care which. `BufRead` adds `read_until`, which reads up to and including a delimiter.

### The `?` operator and `From`

Reading can fail with an `io::Error`, but the function returns a `ParseError`. `?` converts the error with the `From` trait. You write one `impl From<io::Error> for ParseError`, and every `reader.read_until(...)?` in the function works.

### Owned and borrowed values

The result is `Vec<Vec<u8>>`, owned bytes. In lesson 2 the result borrowed from the input, but here the reader reuses its buffer, so a borrowed slice could not outlive the next read. Owned values can go to another thread and live as long as you need.

### Trade-off

Reading from a stream instead of a slice handles several commands per connection and partial reads. The price is the copy into owned `Vec<u8>` values. The announced length is not trusted either: `take` limits the read, and `read_to_end` grows the buffer only as bytes arrive, so a client that announces a huge value and sends nothing does not make the server allocate it.
