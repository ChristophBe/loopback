---
id: rust-redis-05-accept-tcp-connections
type: lesson
language: rust
project: redis-server
order: 5
title: Accept TCP connections
minutes: 5
xp: 70
ownedFiles:
  - src/lib.rs
  - src/server.rs
  - tests/server_tcp.rs
referenceSolution: solutions/05-accept-tcp-connections
starterFiles: starter/05-accept-tcp-connections
testFiles: tests/05-accept-tcp-connections
hints:
  - 'Loop on `listener.incoming()`. For each connection clone the handler with `Arc::clone(&handler)` and start `thread::spawn(move || ...)`, so one slow client cannot block the others.'
  - 'Wrap a clone of the stream in a `BufReader` once (`stream.try_clone()`), and call `read_command` in a loop. Write each reply to the original stream with `write_reply`. When the function returns, the stream is dropped and the connection closes.'
  - '`Ok(None)`, `ParseError::Io(_)` and `ParseError::Incomplete` mean the client left, the network failed or the command was cut off: just return. Any other error is invalid input: write `Reply::Error("ERR protocol error".to_string())`, then return.'
  - '`ping` returns `Reply::Simple("PONG".to_string())`. The `Handler` type is given.'
failureExplanations:
  serve_answers_ping: 'A `PING` command must get `+PONG\r\n`, and the connection must stay open for the next command. Read in a loop and write each reply with `write_reply`.'
  serve_two_clients_at_once: 'A second client must be served while the first one is connected and silent. Handle each connection on its own thread (`thread::spawn(move || ...)`) instead of in the accept loop.'
  serve_closes_on_eof: 'When the client closes its side, `read_command` returns `Ok(None)`. Return from the connection function so the stream is dropped and closed, or it stays open forever.'
  serve_rejects_malformed_input: 'Input that is not a command, such as `+OK\r\n`, must get an error reply that starts with `-ERR`, and then the server closes the connection. The stream cannot be trusted after a protocol error.'
---

## Objective

Accept TCP connections and answer `PING` with `+PONG\r\n`, one thread per connection.

## Instructions

Open `src/server.rs`. The `pub mod server;` line in `src/lib.rs` is there already, and so is the `Handler` type. Implement `serve` and `ping`.

- `serve(listener, handler)` accepts connections on the bound `TcpListener` and serves each one on its own thread.
- A connection reads commands with `read_command`, passes the arguments to the handler and writes the reply with `write_reply`. It handles any number of commands.
- At the end of the stream it returns, which closes the connection.
- When the data is invalid, it writes the reply `-ERR protocol error` and closes the connection. A truncated command or a network error only closes it, because nobody is left to read a reply.
- `serve` runs until accepting fails and returns that error. The tests run it in a thread that ends with the test process.
- `ping` is a handler that returns `+PONG\r\n` for every command.

The tests bind `127.0.0.1:0`, so the operating system picks a free port and parallel tests do not collide. Run `cargo test` to check your work.

### `move` closures and threads

`thread::spawn` runs a closure on a new thread. That thread may outlive the function that started it, so the closure cannot borrow the stream or the handler. `move` makes the closure take ownership of them, and the compiler checks that nothing is used after the move.

### Trait objects and `Arc`

A handler is any function from arguments to a reply. `dyn Fn(&[Vec<u8>]) -> Reply` is a trait object: one type that stands for all of them, so lesson 6 can plug in a dispatcher. The trait object has no fixed size, so it lives in an `Arc`. `Arc::clone` copies the pointer, not the handler, and every connection thread holds one. `Send + Sync` is the promise that the handler may be used from several threads.

### Trade-off

One OS thread per connection keeps the connection code straight-line: read, handle, write. The price is a stack per connection and no limit on the number of connections. A client that connects and sends nothing holds a thread and a socket for as long as it likes, and a client that never reads its replies can block a thread in a write. The server sets no timeouts. An async runtime scales further, but it adds a dependency and a second way to write functions, so this course does not use one.
