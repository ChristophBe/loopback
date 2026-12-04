---
id: rust-redis-07-add-get-and-set
type: lesson
language: rust
project: redis-server
order: 7
title: Add GET and SET
minutes: 5
xp: 80
ownedFiles:
  - src/lib.rs
  - src/store.rs
  - src/store/shared.rs
  - src/server.rs
  - src/server/kv.rs
  - tests/store_basic.rs
  - tests/server_kv.rs
referenceSolution: solutions/07-add-get-and-set
starterFiles: starter/07-add-get-and-set
testFiles: tests/07-add-get-and-set
hints:
  - '`Store` already has a `HashMap<Vec<u8>, Vec<u8>>`. `set` is `self.values.insert(key, value)`. `get` takes a `&[u8]` and returns `self.values.get(key).cloned()`: `Option::cloned` turns the borrowed `Option<&Vec<u8>>` into an owned `Option<Vec<u8>>`.'
  - '`SharedStore` methods take the lock first: `self.lock().set(key, value)`. The guard unlocks when it goes out of scope, at the end of the statement. A reference into the store could not outlive the guard, which is why `get` returns a copy.'
  - 'In `register`, give each command its own handle: `let reader = store.clone();` for `GET`, and the original for `SET`. A `move` closure takes ownership of what it uses, so two closures cannot share one variable.'
  - 'Match on the slice. `GET` is `[_, key]` and `SET` is `[_, key, value]`. The closure gets `&[Vec<u8>]`, so `key` is a `&Vec<u8>` and `reader.get(key)` works. `SET` needs owned values: `key.clone()`. Everything else is `wrong_arg_count("get")` or `wrong_arg_count("set")`.'
failureExplanations:
  store_set_get: '`get` must return what `set` stored, as `Some(value)`. An empty value is a value: return `Some(vec![])`, not `None`. Keys and values are bytes, so `\r\n` and zero bytes are fine.'
  store_get_missing: 'A key that was never set returns `None`, also the empty key. Do not turn a missing key into an empty value.'
  store_set_overwrites: 'A second `set` on the same key replaces the value and does not add a key. `HashMap::insert` does that, and `len` must stay 1.'
  get_command: '`GET key` replies with `Reply::Bulk(value)`, with `Reply::Null` for a missing key and with `Reply::Bulk(vec![])` for an empty value. The name is case-insensitive, which the dispatcher already handles. `GET` takes exactly one argument, and any other count is the error of `wrong_arg_count`. Do not put the key into an error reply.'
  set_command: '`SET key value` stores the value and replies `Reply::Simple("OK")`. It takes exactly two arguments. Any other count gets the error of `wrong_arg_count`, which contains `wrong number of arguments`, and the store stays unchanged. A second `SET` replaces the value.'
  kv_keeps_the_other_commands: '`register` only adds `GET` and `SET`. `PING` and `ECHO` still come from `Dispatcher::new`, and a command that is not in the table is still an error that starts with `ERR`. Do not create a new `Dispatcher` inside `register`.'
---

## Objective

Keep byte-string values in a store and serve `SET` and `GET`.

## Instructions

Implement `Store` in `src/store.rs`, `SharedStore` in `src/store/shared.rs` and the commands in `src/server/kv.rs`. The `pub mod store;` line in `src/lib.rs` and the `pub mod kv;` line in `src/server.rs` are there already.

- `Store::new()` returns an empty store. `set(key, value)` stores a value and replaces an earlier one. `get(key)` returns `Some(value)` or `None`. `len` and `is_empty` count the keys.
- `SharedStore` is a handle that you can clone and give to many threads. It has the same methods, and they take `&self`. The `Arc<Mutex<Store>>` inside and the `lock` helper are there already.
- `kv::register(&mut dispatcher, store)` adds `GET` and `SET` to the command table of lesson 6.
- `GET key` replies with the value as `Reply::Bulk`, or with `Reply::Null` when the key does not exist. An empty value is a bulk string of length 0.
- `SET key value` stores the value and replies `Reply::Simple("OK")`.
- `GET` takes one argument and `SET` two. Any other count gets `wrong_arg_count`, as in lesson 6.
- Never put what the client sent into an error reply.

`PING` and `ECHO` keep working, because `register` adds to the table and does not replace it. Run `cargo test` to check your work.

### `&mut self` and the borrow checker

`Store::set` takes `&mut self`. The borrow checker allows one `&mut` reference at a time, and no `&` reference next to it, so a `set` can never run while someone reads the same store. That rule is checked when you compile, and it costs nothing at run time. The server runs a thread per connection, so the commands need one store that many threads can reach. `Arc` gives them shared ownership and `Mutex` gives each thread `&mut` access in turn. Try to remove the `Mutex`: the compiler refuses, because a `Store` that several threads change would be a data race.

### Trade-off: one `Mutex`

One `Mutex` around the whole store is the simplest correct answer. The price is that every command waits for every other one, even two `GET` calls that could run together. Lesson 9 improves that without changing the methods of `SharedStore`. `get` returns an owned `Vec<u8>`, a copy, because a reference into the map could not outlive the lock guard. A copy costs time for a big value, and it keeps the lock short.
