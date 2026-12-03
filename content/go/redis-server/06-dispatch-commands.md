---
id: go-redis-06-dispatch-commands
type: lesson
language: go
project: redis-server
order: 6
title: Dispatch commands
minutes: 5
xp: 70
ownedFiles:
  - server/dispatch.go
  - server/dispatch_test.go
referenceSolution: solutions/06-dispatch-commands
starterFiles: starter/06-dispatch-commands
testFiles: tests/06-dispatch-commands
hints:
  - 'Keep a `map[string]command` that is keyed by the upper-case name. Each entry holds the number of arguments and the function to run.'
  - 'Look the name up with `strings.ToUpper(args[0])`, so `ping`, `PING` and `PiNg` find the same entry.'
  - 'Count the arguments after the name: `len(args)-1`. Check an empty `args` first, because `args[0]` would panic.'
  - 'Reply with `resp.WriteError` into a `bytes.Buffer`. Keep the text of the error free of what the client sent, because a `\r\n` in it would break the reply.'
failureExplanations:
  TestDispatchPing: '`Dispatch([]string{"PING"})` must return `+PONG\r\n`. Register `Ping` from lesson 5 in the table.'
  TestDispatchEcho: '`ECHO` replies with its argument as a bulk string. The length is the number of bytes, and an empty argument or one with `\r\n` inside is valid.'
  TestDispatchLowercase: 'Command names are case-insensitive. Convert the name to upper case before the lookup.'
  TestDispatchUnknownCommand: 'A name that is not in the table, an empty command, or a huge or odd name must get a short single-line error that starts with `-ERR`. Do not copy the name into the error: it may contain `\r\n` or be megabytes long.'
  TestDispatchWrongArgCount: '`ECHO` takes one argument and `PING` none. For any other count return an error that contains `wrong number of arguments`, and do not run the command.'
---

## Objective

Look up a command by name and answer errors with a RESP error.

## Instructions

Implement `Dispatch` in `server/dispatch.go`. It is a `Handler`, so `Serve(l, Dispatch)` plugs it into the server from lesson 5.

- Look up `args[0]` in a table, ignoring case. The table has `PING`, which runs `Ping`, and `ECHO`.
- `ECHO message` replies with `message` as a bulk string and takes exactly one argument. `PING` takes none.
- An unknown command, a name longer than 32 bytes, or an empty `args` gets an error that starts with `-ERR` and is one line.
- A command with the wrong number of arguments gets an error that starts with `-ERR wrong number of arguments`.
- `Serve` and `Ping` from lesson 5 stay in `server/server.go`, and `Dispatch` uses `Ping`.
- Never put what the client sent into an error reply. It may contain `\r\n` or be very long.

## Trade-off: a table instead of a switch

A map from name to function adds a command without touching the others, and the argument count sits next to the command it belongs to. A `switch` is easier to read at first, but it grows into one long function that every new command edits. The price of the table is that you have to look in two places to see what a command does: the entry and the function.
