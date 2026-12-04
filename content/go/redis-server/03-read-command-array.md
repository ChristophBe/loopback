---
id: go-redis-03-read-command-array
type: lesson
language: go
project: redis-server
order: 3
title: Read a command array
minutes: 5
xp: 60
ownedFiles:
  - resp/command.go
  - resp/command_test.go
referenceSolution: solutions/03-read-command-array
starterFiles: starter/03-read-command-array
testFiles: tests/03-read-command-array
hints:
  - 'Read the header line with `r.ReadString(''\n'')`. `*2\r\n` announces two bulk strings.'
  - For each element read its `$n\r\n` line, then `n+2` bytes with `io.ReadFull`. Pass both to `ParseBulkString`.
  - Return `io.EOF` unchanged when the stream ends before the first byte of a command, so the caller can tell a closed connection from a broken one.
failureExplanations:
  TestReadCommand: The input `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n` must return `GET` and `k`. Read the array header, then one bulk string per element.
  TestReadCommandTwoInARow: Two commands are in the same reader. Read only the bytes of one command, so the next call finds the start of the second.
  TestReadCommandEOF: An empty reader must return `io.EOF` itself, not a wrapped or new error.
  TestReadCommandNotAnArray: A command must start with `*`. Return an error for any other first byte.
  TestReadCommandHugeLengths: 'A huge array or bulk length must give an error and must not allocate that much memory. Check the count and the length against a limit before you make a slice or a buffer of that size.'
---

## Objective

Read one command from a stream.

## Instructions

Implement `ReadCommand` in `resp/command.go`. It reads one command from a `*bufio.Reader` and returns its arguments.

- `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n` returns `[]string{"GET", "k"}`.
- Read only the bytes of one command. A second command in the reader stays there for the next call.
- Return `io.EOF` when the reader is empty.
- Return an error when the input does not start with `*`, the count is not a number or an element is not a valid bulk string.

Use `ParseBulkString` from lesson 2 for each element.

## Trade-off: stream instead of string

Reading from a stream handles several commands per connection and partial reads. The price is that the parser owns a `bufio.Reader` and the buffering that comes with it: you must not read past the end of the command.
