---
id: rust-redis-06-dispatch-commands
type: lesson
language: rust
project: redis-server
order: 6
title: Dispatch commands
minutes: 5
xp: 70
ownedFiles:
  - src/server.rs
  - src/server/dispatch.rs
  - tests/server_dispatch.rs
referenceSolution: solutions/06-dispatch-commands
starterFiles: starter/06-dispatch-commands
testFiles: tests/06-dispatch-commands
hints:
  - 'The table is a `HashMap` from the upper-case name to a boxed closure. `register` is given: it stores `name.to_ascii_uppercase()` as the key.'
  - 'Look the name up with `args[0].to_ascii_uppercase()`, so `ping`, `PING` and `PiNg` find the same entry. Check `args.first()` first, because `args[0]` panics on an empty command.'
  - 'A closure gets all the arguments, the name included. Match on the slice: `match args { [_, message] => ..., _ => wrong_arg_count("echo") }`. `PING` is `[_]`.'
  - 'Keep what the client sent out of the error text. Use fixed messages such as `ERR unknown command`, because a `\r\n` in it would break the reply and a megabyte name would be copied back.'
failureExplanations:
  dispatch_ping: '`dispatch(&["PING"])` must return `Reply::Simple("PONG")`. Register `ping` from lesson 5 in `Dispatcher::new`.'
  dispatch_echo: '`ECHO` replies with its argument as `Reply::Bulk`. An empty argument or one with `\r\n` inside is valid.'
  dispatch_lowercase: 'Command names are case-insensitive. Convert the name to upper case before the lookup.'
  dispatch_unknown_command: 'A name that is not in the table, an empty command, or a huge or odd name must get a short single-line `Reply::Error` that starts with `ERR`. Do not copy the name into the error: it may contain `\r\n` or be megabytes long.'
  dispatch_wrong_arg_count: '`ECHO` takes one argument and `PING` none. For any other count return the error of `wrong_arg_count`, which contains `wrong number of arguments`.'
  dispatch_registered_command_keeps_its_state: 'A command added with `register` must be found like the built-in ones, by any spelling of its name, and it may use values it captured. `handler()` must give the same answers as `dispatch`.'
---

## Objective

Look up a command by name, ignoring case, and answer unknown commands and wrong argument counts with an error reply. Add `ECHO`.

## Instructions

Open `src/server/dispatch.rs`. The `pub mod dispatch;` line in `src/server.rs` is there already, and so are the `Dispatcher` type, `register`, `handler` and `wrong_arg_count`. Implement `Dispatcher::new` and `Dispatcher::dispatch`.

- `new` registers `PING`, which runs `ping` from lesson 5, and `ECHO`.
- `ECHO message` replies with `message` as `Reply::Bulk` and takes exactly one argument. `PING` takes none.
- `dispatch` looks up `args[0]`, ignoring case, and runs the command with all the arguments.
- An unknown command, a name longer than 32 bytes, or an empty `args` gets a one-line `Reply::Error` that starts with `ERR`.
- A command with the wrong number of arguments gets `wrong_arg_count`, which starts with `ERR wrong number of arguments`.
- Never put what the client sent into an error reply.

`serve` and `ping` stay in `src/server.rs`. `dispatcher.handler()` returns a `Handler`, so `serve(listener, Dispatcher::new().handler())` is a server that knows `PING` and `ECHO`. Run `cargo test` to check your work.

### Boxed closures that capture state

The table holds `Box<dyn Fn(&[Vec<u8>]) -> Reply + Send + Sync>` values. Each command is a closure, and a closure can capture values from where it is written. Lesson 7 uses this to give the commands a store. The `Box` is needed because closures have different sizes, and the table needs one size.

### Trade-off

A `HashMap` from name to command adds a command without touching the others, where a `match` is easier to read at first but grows into one long function that every new command edits. Boxed closures, and not plain `fn` pointers, let a command capture state, at the price of a heap allocation and a dynamic call per command. Each command checks its own argument count, which keeps `register` simple and lets a later command, such as `SET` with options, take a variable number.
