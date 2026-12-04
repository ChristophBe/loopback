---
id: go-redis-01-parse-simple-string
type: lesson
language: go
project: redis-server
order: 1
title: Parse a simple string
minutes: 5
xp: 50
ownedFiles:
  - resp/parse.go
  - resp/parse_test.go
referenceSolution: solutions/01-parse-simple-string
starterFiles: starter/01-parse-simple-string
testFiles: tests/01-parse-simple-string
hints:
  - A simple string starts with `+` and ends with `\r\n`.
  - Strip the prefix and the trailing `\r\n`, then return what is left.
failureExplanations:
  TestParseSimpleString: 'Parse("+OK\r\n") must return `OK` and no error. Strip the leading `+` and the trailing `\r\n`, nothing else.'
  TestParseSimpleStringMissingPrefix: The input has no `+` prefix, so Parse must return an error instead of text.
---

## Objective

Parse a RESP simple string.

## Instructions

Return the text of a RESP simple string such as `+OK\r\n`.

Return an error when the input has no `+` prefix.

## Trade-off: a type byte and CRLF

RESP frames its data with a type byte and `\r\n` instead of a fixed header. A person can read it, and `telnet` can talk to the server. The price is that the parser scans for the terminator.
