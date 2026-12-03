---
id: go-redis-04-write-replies
type: lesson
language: go
project: redis-server
order: 4
title: Write replies
minutes: 5
xp: 60
ownedFiles:
  - resp/write.go
  - resp/write_test.go
referenceSolution: solutions/04-write-replies
starterFiles: starter/04-write-replies
testFiles: tests/04-write-replies
hints:
  - 'Each reply is a type byte, the data and `\r\n`: `+OK\r\n`, `-ERR ...\r\n`, `:42\r\n`, `$5\r\nhello\r\n`.'
  - Build the whole reply in one byte slice and call `w.Write` once. `strconv.AppendInt` appends a number to a slice without an extra string.
  - A bulk string announces `len(s)` bytes, not the number of characters, and its payload may contain `\r\n`. Simple strings and errors may not, so return an error for them.
  - Return the error of `w.Write` to the caller.
failureExplanations:
  TestWriteSimpleString: '`WriteSimpleString(w, "OK")` must write `+OK\r\n`. Write the `+`, the text and the closing `\r\n`.'
  TestWriteSimpleStringRejectsLineBreak: A `\r` or `\n` in a simple string or an error ends the line early, so a client would read the rest as a new reply. Return an error and write nothing.
  TestWriteError: '`WriteError(w, "ERR unknown command")` must write `-ERR unknown command\r\n`. The error starts with `-` and the message is written as it is.'
  TestWriteInteger: An integer is `:`, the decimal number and `\r\n`. Negative numbers keep their `-`. Do not negate the number yourself, because `math.MinInt64` has no positive counterpart.
  TestWriteBulkString: The length is the number of bytes of the payload, written in decimal after `$`. An empty string is `$0\r\n\r\n` and the payload may contain `\r\n`.
  TestWriteNull: A missing value is the null bulk string `$-1\r\n`, with no payload and no second `\r\n`.
  TestWriteReturnsWriterError: When the writer fails, for example because the client closed the connection, return that error instead of dropping it.
---

## Objective

Write the four RESP reply types the server needs.

## Instructions

Implement the five functions in `resp/write.go`. Each writes one reply to an `io.Writer`.

- `WriteSimpleString(w, "OK")` writes `+OK\r\n`.
- `WriteError(w, "ERR unknown command")` writes `-ERR unknown command\r\n`.
- `WriteInteger(w, 42)` writes `:42\r\n`. It takes an `int64`.
- `WriteBulkString(w, "hello")` writes `$5\r\nhello\r\n`. The payload may contain any bytes, including `\r\n`.
- `WriteNull(w)` writes the null bulk string `$-1\r\n`.
- A simple string or error text that contains `\r` or `\n` is an error: write nothing and return an error.
- Return the error of the writer.

Your parsers from lessons 1 to 3 stay in `resp/`. Their tests still run.

## Trade-off: write to an io.Writer

Writing to an `io.Writer` instead of returning a string lets the server write straight to a connection, and the tests write to a `bytes.Buffer`. The price is that every write can fail, so each function returns an error that the caller must handle.
