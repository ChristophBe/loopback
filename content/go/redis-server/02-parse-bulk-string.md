---
id: go-redis-02-parse-bulk-string
type: lesson
language: go
project: redis-server
order: 2
title: Parse a bulk string
minutes: 5
xp: 50
ownedFiles:
  - resp/bulk.go
  - resp/bulk_test.go
referenceSolution: solutions/02-parse-bulk-string
starterFiles: starter/02-parse-bulk-string
testFiles: tests/02-parse-bulk-string
hints:
  - 'A bulk string is `$`, a length, `\r\n`, exactly that many bytes and a final `\r\n`. Find the first `\r\n` to split the header from the payload.'
  - Convert the length with `strconv.Atoi`. A length of `-1` is the null bulk string and has no payload.
  - Slice the payload by its length, not by searching for `\r\n`, and check that `\r\n` follows it. The payload may contain `\r\n` itself.
failureExplanations:
  TestParseBulkString: The input `$5\r\nhello\r\n` must return `hello` with present set to true. Check that you cut the header off at the first `\r\n` and read exactly the announced number of bytes.
  TestParseBulkStringWithCRLFInside: The payload contains `\r\n`. Take as many bytes as the length says instead of stopping at the next `\r\n`.
  TestParseBulkStringNull: The input `$-1\r\n` is the null bulk string. Return no error, an empty string and present set to false.
  TestParseBulkStringShortData: The input has fewer bytes than the length announces, or no closing `\r\n`. Return an error instead of slicing out of range.
  TestParseBulkStringHugeLength: 'A length such as 9223372036854775807 is larger than the data, so return an error. Compare the length with the bytes you have before you slice or add 2 to it, because the sum can overflow.'
---

## Objective

Parse a RESP bulk string, including the null bulk string.

## Instructions

Implement `ParseBulkString` in `resp/bulk.go`. It takes the whole frame as a string and returns the payload and whether a value is present.

- `$5\r\nhello\r\n` returns `hello` and `true`.
- `$-1\r\n` is the null bulk string. It returns an empty string, `false` and no error.
- The payload may contain `\r\n`, so read exactly as many bytes as the length says.
- Return an error when the prefix is not `$`, the length is not a number or is below `-1`, the data is shorter than the length or the closing `\r\n` is missing.

Your code from lesson 1 stays in `resp/parse.go`. Its tests still run.

## Trade-off: length prefix

A length prefix makes the value binary-safe, because the payload may contain `\r\n`. The price is that the parser has to trust the length and check it against the data it has. A wrong length must become an error, never a panic.
