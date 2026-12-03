---
id: go-redis-05-accept-tcp-connections
type: lesson
language: go
project: redis-server
order: 5
title: Accept TCP connections
minutes: 5
xp: 70
ownedFiles:
  - server/server.go
  - server/server_test.go
referenceSolution: solutions/05-accept-tcp-connections
starterFiles: starter/05-accept-tcp-connections
testFiles: tests/05-accept-tcp-connections
hints:
  - 'Loop on `l.Accept()`. For each connection start `go serveConn(conn, h)`, so one slow client cannot block the others.'
  - Wrap the connection in a `bufio.NewReader` once and call `resp.ReadCommand` in a loop. Close the connection when the loop ends.
  - '`io.EOF`, `io.ErrUnexpectedEOF` and `net.Error` mean the client left or the network failed: just close. Any other error is invalid input: write `resp.WriteError(conn, "ERR protocol error")`, then close.'
  - When `l.Accept()` fails with an error that satisfies `errors.Is(err, net.ErrClosed)`, the listener was closed on purpose. Return nil.
failureExplanations:
  TestServeAnswersPing: 'A `PING` command must get `+PONG\r\n`, and the connection must stay open for the next command. Read in a loop and write each reply with `conn.Write`.'
  TestServeTwoClientsAtOnce: 'A second client must be served while the first one is connected and silent. Handle each connection in its own goroutine (`go serveConn(...)`) instead of in the accept loop.'
  TestServeClosesOnEOF: 'When the client closes its side, `ReadCommand` returns `io.EOF`. Return from the connection loop and close the connection, or it stays open forever.'
  TestServeRejectsMalformedInput: Input that is not a command, such as `+OK\r\n`, must get an error reply that starts with `-ERR`, and then the server closes the connection. The stream cannot be trusted after a protocol error.
  TestServeStopsWhenListenerCloses: Closing the listener makes `Accept` fail with `net.ErrClosed`. Return nil for that error so the caller can tell a clean stop from a failure.
---

## Objective

Accept TCP connections and answer `PING`.

## Instructions

Implement `Serve` and `Ping` in `server/server.go`.

- `Serve(l, h)` accepts connections on the listener `l` and serves each one in its own goroutine.
- A connection reads commands with `resp.ReadCommand`, passes the arguments to the `Handler` `h` and writes the bytes it returns. It handles any number of commands.
- At `io.EOF` it closes the connection.
- When the data is invalid, it writes the error reply `-ERR protocol error` and closes the connection. A truncated command or a network error only closes it, because nobody is left to read a reply.
- `Serve` returns nil when the listener is closed, and the error of `Accept` otherwise.
- `Ping` is a `Handler` that returns `+PONG\r\n` for every command. Use `resp.WriteSimpleString` from lesson 4.

The `Handler` type is given. Lesson 6 plugs in a dispatcher that looks up the command.

## Trade-off: one goroutine per connection

One goroutine per connection keeps the handler straight-line code: read, handle, write. Goroutines are cheap in Go, so this scales to thousands of clients. The price is that nothing limits the number of connections yet, and a client that connects and sends nothing holds a goroutine and a socket for as long as it likes. `Serve` also does not close or wait for the connections it has started when the listener closes.
