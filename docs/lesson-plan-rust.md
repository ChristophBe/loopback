# Rust lesson plan: Redis-style server

The eleven lessons of the Redis-style server for Rust (see [mvp.md](../mvp.md), In scope). The MVP planned ten. Lesson 8 was split in two after the difficulty review (#213, #229), because ten was a scope estimate and not a fixed number. Each lesson is one small change of about 5 minutes and follows [content-format.md](content-format.md). This page is the plan the lessons are written from. It does not contain the lessons. It mirrors the [Go lesson plan](lesson-plan-go.md), so the two courses build the same server in the same order. The one difference is lesson 10: the Rust compiler already forces a lock in lesson 7, so lesson 10 refines that lock instead of adding it. The Go course is not split yet, so its numbers differ from lesson 8 on.

## Rules for every lesson

- **Order:** lesson `n` is `content/rust/redis-server/NN-slug.md` with `order: n`. Difficulty rises: lessons 1 to 4 are pure functions on strings and bytes, lessons 5 and 6 add the network, lessons 7 to 9 add state and time, lessons 10 and 11 add shared state and threads.
- **Builds on the previous lesson:** the starter code of lesson `n` is the reference solution of lesson `n-1`, plus a stub for the files that lesson `n` owns. The replay applies the lessons in order and runs each lesson's tests against its own reference solution (see `make replay`).
- **New files first:** a lesson creates new files where it can, so it does not overwrite earlier work. A new module needs a `mod` line in its parent file (`src/resp.rs`, `src/lib.rs`, `src/server.rs` or `src/store.rs`). The parent is listed in `ownedFiles`, and its starter is the earlier reference solution plus that `mod` line, so the learner does not have to write it. When a lesson has to change code an earlier lesson wrote, it lists that file in `ownedFiles` and its starter contains the earlier reference solution.
- **Stable API:** a lesson only adds to the public API of the earlier lessons and never changes a signature, so the tests of earlier lessons keep compiling and no lesson owns an earlier lesson's test file. Where behaviour grows, the lesson adds a method next to the old one (lesson 8 adds `set_ex` next to `set`).
- **Tests:** the tests are integration tests in `tests/`, one file per lesson, so they use only the public API and never overwrite earlier tests. `cargo test` runs the tests of all earlier lessons too, so a change that breaks them is caught. Each lesson has a test per likely failure, and `failureExplanations` names it by its test function name.
- **Dependencies:** none. The course uses only the standard library, so the template crate (`content/template-rust`) needs no network access and the check starts fast.
- **Layout:** the modules are `resp` (protocol), `server` (network and commands) and `store` (data), all in the crate of [`content/template-rust`](../content/template-rust). All `ownedFiles` are relative to the project root.
- **Ownership and error handling as needed:** the Rust concepts are not taught as a separate block. Each lesson introduces the one it needs, and the table under Coverage lists where. A lesson body explains the concept in a few sentences next to the code that uses it, and does not assume knowledge from a later lesson.
- **Trade-off:** each lesson body has one short section that explains the design trade-off named in the table below.

## Overview

| # | Lesson | Module | XP | Minutes |
| --- | --- | --- | --- | --- |
| 1 | Parse a simple string | `resp` | 50 | 5 |
| 2 | Parse a bulk string | `resp` | 50 | 5 |
| 3 | Read a command array | `resp` | 60 | 5 |
| 4 | Write replies | `resp` | 60 | 5 |
| 5 | Accept TCP connections | `server` | 70 | 5 |
| 6 | Dispatch commands | `server` | 70 | 5 |
| 7 | Add GET and SET | `store`, `server` | 80 | 5 |
| 8 | Store deadlines and lazy expiry | `store` | 85 | 5 |
| 9 | Expire keys with SET EX | `server` | 90 | 5 |
| 10 | Share the store between threads | `store`, `server` | 100 | 5 |
| 11 | Sweep expired keys and stop cleanly | `store` | 110 | 5 |

## Coverage

| Topic | Lessons |
| --- | --- |
| RESP parsing | 1, 2, 3 |
| RESP writing | 4 |
| TCP server | 5, 6 |
| `GET` and `SET` | 7 |
| Expiry | 8, 9, 11 |
| Concurrency basics | 5, 7, 10, 11 |

| Rust concept | Introduced in | Used again in |
| --- | --- | --- |
| Borrowing with `&str` and lifetimes in return types | 1 | 2, 3 |
| `Result` and a custom error enum | 1 | 2 to 11 |
| `Option` for a value that may be missing | 2 | 3, 7, 8, 9 |
| The `?` operator and `From` for error conversion | 3 | 4, 5, 9 |
| Owned values (`Vec<u8>`, `String`) against borrowed slices | 3 | 6, 7 |
| Traits as bounds (`Read`, `BufRead`, `Write`) | 3 | 4, 5 |
| `move` closures and moving values into a thread | 5 | 7, 10 |
| Trait objects (`dyn Fn`) and `Arc` | 5 | 6, 7, 8 |
| Boxed closures that capture state | 6 | 7 |
| `&mut self` and the borrow checker | 7 | 8, 10 |
| `Mutex` | 7 | 10, 11 |
| Injecting a dependency with a trait | 8 | 11 |
| Parsing text at the edge of the program (`str::parse`, range check) | 9 | none |
| `RwLock` and lock poisoning | 10 | 11 |
| `Drop` and joining a thread | 11 | none |

## Lessons

`src/main.rs` stays the template placeholder in every lesson. The tests build the dispatcher, the store and the server themselves, so no lesson owns the wiring of a runnable binary.

### 1. Parse a simple string

- **Objective:** parse a RESP simple string such as `+OK\r\n` into `&str` and return an error for input without the `+` prefix. Introduces `Result` and the `ParseError` enum.
- **Owned files:** `src/resp.rs` (starts from the template), `tests/resp_simple_string.rs`.
- **Tests:** `parse_simple_string`, `parse_simple_string_missing_prefix`.
- **Trade-off:** RESP frames its data with a type byte and `\r\n` instead of a fixed header, so a human can read it and `telnet` can talk to the server, at the price of scanning for the terminator. Returning `&str` borrowed from the input avoids a copy, at the price of tying the result to the lifetime of the input.
- **Builds on:** the template repo (`src/resp.rs`). This lesson exists as `content/rust/redis-server/01-parse-simple-string.md`.

### 2. Parse a bulk string

- **Objective:** parse a length-prefixed bulk string such as `$5\r\nhello\r\n` from bytes, including the null bulk string `$-1\r\n`, which returns `None`.
- **Owned files:** `src/resp.rs` (starts from the lesson 1 solution plus `pub mod bulk;`), `src/resp/bulk.rs` (stub), `tests/resp_bulk_string.rs`.
- **Tests:** `parse_bulk_string`, `parse_bulk_string_with_crlf_inside`, `parse_bulk_string_null`, `parse_bulk_string_short_data`, `parse_bulk_string_invalid_length`, `parse_bulk_string_length_longer_than_data`, `parse_bulk_string_missing_terminator`.
- **Trade-off:** a length prefix makes the value binary-safe, because the payload may contain `\r\n`, so the parser works on `&[u8]` and not on `&str`, which would reject bytes that are not UTF-8. The parser has to trust the length and check it against the data it has.
- **Builds on:** 1 (the `resp` module, `ParseError` and the CRLF handling).

### 3. Read a command array

- **Objective:** read one command, an array of bulk strings such as `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n`, from a `BufRead` and return its arguments as `Vec<Vec<u8>>`, or `None` at the end of the stream.
- **Owned files:** `src/resp.rs` (starts from the lesson 2 solution plus `pub mod command;`), `src/resp/command.rs` (stub), `tests/resp_command.rs`.
- **Tests:** `read_command`, `read_command_two_in_a_row`, `read_command_eof`, `read_command_not_an_array`, `read_command_truncated`, `read_command_huge_length`, `read_command_invalid_length`.
- **Trade-off:** reading from a stream instead of a slice handles several commands per connection and partial reads, at the price of returning owned `Vec<u8>` values, because the reader reuses its buffer and a borrowed result could not outlive the next read. The `?` operator and `From<io::Error> for ParseError` keep the error handling short.
- **Builds on:** 2 (the bulk string parser).

### 4. Write replies

- **Objective:** write the four reply types the server needs through a `Reply` enum: simple string, error, integer and bulk string (with the null bulk string for a missing value).
- **Owned files:** `src/resp.rs` (starts from the lesson 3 solution plus `pub mod write;`), `src/resp/write.rs` (stub), `tests/resp_write.rs`.
- **Tests:** `write_simple_string`, `write_simple_string_rejects_line_break`, `write_error`, `write_integer`, `write_bulk_string`, `write_null`, `write_returns_writer_error`.
- **Trade-off:** writing to anything that implements `Write` lets the server write straight to a `TcpStream` and the tests write to a `Vec<u8>`, at the price of returning an `io::Result` that every caller has to handle. A `Reply` enum separates what to say from how it is encoded, at the price of one more type.
- **Builds on:** 3 (the `resp` module). Closes the protocol part: read in 1 to 3, write in 4.

### 5. Accept TCP connections

- **Objective:** take a bound `TcpListener` and a `Handler`, accept connections and answer `PING` with `+PONG\r\n` on each, one thread per connection.
- **Owned files:** `src/lib.rs` (starts from the template plus `pub mod server;`), `src/server.rs` (stub), `tests/server_tcp.rs`.
- **Tests:** `serve_answers_ping`, `serve_two_clients_at_once`, `serve_closes_on_eof`, `serve_rejects_malformed_input`. The tests bind `127.0.0.1:0` to get a free port, so parallel tests do not collide, and run `serve(listener, handler)` in a detached thread. The accept loop ends with the test process, and each connection thread ends on EOF.
- **Trade-off:** one OS thread per connection keeps the handler straight-line code and needs no dependency, at the price of a stack per connection and no limit on connections. An async runtime scales further and adds a dependency and a second way to write functions, so the course does not use it.
- **Builds on:** 3 and 4 (read a command, write a reply). The `Handler` is an `Arc<dyn Fn(&[Vec<u8>]) -> Reply + Send + Sync>`, so lesson 6 can plug in a dispatcher. The lesson explains `move` closures, trait objects and why the handler is wrapped in an `Arc`.

### 6. Dispatch commands

- **Objective:** look up a command by name, case-insensitively, in a command table, and answer unknown commands and wrong argument counts with an error reply. Add `ECHO`.
- **Owned files:** `src/server.rs` (starts from the lesson 5 solution plus `pub mod dispatch;`), `src/server/dispatch.rs` (stub), `tests/server_dispatch.rs`.
- **Tests:** `dispatch_ping`, `dispatch_echo`, `dispatch_lowercase`, `dispatch_unknown_command`, `dispatch_wrong_arg_count`, `dispatch_registered_command_keeps_its_state`.
- **Trade-off:** a `HashMap` from name to command adds a command without touching the others, where a `match` is easier to read at first but grows into one long function. The table holds `Box<dyn Fn(&[Vec<u8>]) -> Reply + Send + Sync>` values and not plain `fn` pointers, so a command can capture state such as the store in lesson 7, at the price of a heap allocation and a dynamic call per command.
- **Builds on:** 5 (the `Handler` type) and 4 (error replies). `Dispatcher::new`, `Dispatcher::register(name, command)` and `Dispatcher::handler()` (which returns a `Handler`) are the API that lesson 7 and later lessons use.

### 7. Add GET and SET

- **Objective:** keep byte-string values in an in-memory `Store` and serve `SET key value` and `GET key`, with the null bulk string for a missing key.
- **Owned files:** `src/lib.rs` (starts from the lesson 5 solution plus `pub mod store;`), `src/store.rs` (stub, plus `pub mod shared;`), `src/store/shared.rs` (stub), `src/server.rs` (starts from the lesson 6 solution plus `pub mod kv;`), `src/server/kv.rs` (stub), `tests/store_basic.rs`, `tests/server_kv.rs`.
- **Tests:** `store_set_get`, `store_get_missing`, `store_set_overwrites`, `get_command`, `set_command`, `kv_keeps_the_other_commands`. `Store` has `new`, `set(&mut self, key: Vec<u8>, value: Vec<u8>)`, `get(&self, key: &[u8]) -> Option<Vec<u8>>`, `len` and `is_empty` (the sweep tests of lesson 10 need `len`). `SharedStore` is a cloneable handle with the same four methods, which take `&self`. `kv::register(&mut Dispatcher, SharedStore)` adds the commands.
- **Trade-off:** `Store::set` takes `&mut self`, so the borrow checker lets only one caller change the store at a time. The server runs a thread per connection, so the commands share it through `SharedStore`, an `Arc<Mutex<Store>>` inside, and the compiler rejects the version without the lock. One `Mutex` is the simplest correct answer and makes readers wait for each other. Lesson 9 improves that without changing the API. `get` returns an owned `Vec<u8>` because a reference cannot outlive the lock guard.
- **Builds on:** 6 (the command table, where `src/server/kv.rs` registers the commands as closures that capture the shared store).

### 8. Store deadlines and lazy expiry

- **Objective:** give the store keys with a deadline and hide the keys whose time is up when they are read. `set_ex(key, value, ttl)` stores a deadline, `get` returns `None` for an expired key and `set` clears the deadline.
- **Owned files:** `src/store.rs` (starts from the lesson 7 solution plus `pub mod expiry;`, an `Entry` with a deadline and a boxed clock), `src/store/expiry.rs` (stub: the `Clock` trait and the declarations of `SystemClock` and `ManualClock`), `src/store/shared.rs` (starts from the lesson 7 solution plus `set` and a stub `with_clock`), `tests/store_expiry.rs`.
- **Tests:** `set_with_expiry`, `get_after_expiry`, `set_without_expiry_clears_ttl`, `set_ex_with_a_huge_ttl_does_not_panic`. `Store::new` and `SharedStore::new` keep working and use the system clock. The lesson adds `Store::with_clock`, `SharedStore::with_clock` and `set_ex(key, value, ttl)`. `src/store/expiry.rs` holds the `Clock` trait, which is part of the starter, and the learner writes `SystemClock` and `ManualClock` for tests (the starter declares the types and the `ManualClock` fields), `Store::with_clock`, `SharedStore::with_clock`, `is_expired` and `set_ex` on `Store` and `set_ex` on the shared handle. The starter does not build until the clocks implement `Clock`. The `SET` command does not change.
- **Trade-off:** checking the deadline when a key is read (lazy expiry) costs nothing for keys nobody reads, but expired keys that are never read stay in memory. Lesson 11 adds the sweep. The store reads time through a `Clock` trait, so the tests pass a manual clock and do not sleep, at the price of one more type and a boxed trait object in the store.
- **Builds on:** 7 (the store and the shared handle).

### 9. Expire keys with SET EX

- **Objective:** support `SET key value EX seconds` in the command layer and reject every other shape: a `seconds` that is not a whole number from 1 to `MAX_EXPIRY_SECONDS` returns an error reply, and so does any other `SET` with more than two arguments.
- **Owned files:** `src/server/kv.rs` (starts from the lesson 7 solution), `tests/server_kv_expiry.rs`. The starter also holds the lesson 8 solution of the store.
- **Tests:** `set_command_with_ex`, `set_command_without_ex_clears_the_ttl`, `set_ex_invalid_seconds`, `set_with_another_shape_is_a_syntax_error`. The `SET` command checks its own argument count, as the table of lesson 6 asks, so no lesson changes the dispatcher.
- **Trade-off:** a slice pattern per accepted shape shows every shape in one place and the compiler checks it, but each new option needs another arm. Parsing `seconds` with `str::parse` plus a range check shows error handling at the edge of the program: a valid `u64` is not always valid seconds.
- **Builds on:** 8 (`set_ex` and the lazy expiry) and 7 (the `SET` and `GET` commands).

### 10. Share the store between threads

- **Objective:** change the inside of `SharedStore` from a `Mutex` to an `RwLock`, so parallel `GET` calls run together and parallel `GET` and `SET` calls from many threads stay correct.
- **Owned files:** `src/store/shared.rs` (starts from the lesson 8 solution), `tests/store_concurrent.rs`.
- **Tests:** `shared_store_concurrent_set_get`, `shared_store_concurrent_expiry`, `shared_store_clone_sees_writes`, `shared_store_readers_do_not_block_each_other` and `shared_store_survives_a_panicking_thread`. A `Mutex` is correct too, so the first three also pass on the starter. The last two fail on it: one uses a clock that makes two readers wait for each other inside `get`, and one uses a clock that panics under the write lock to poison it.
- **Trade-off:** one `RwLock` around the whole map is easy to prove correct and lets reads run in parallel, but writers block everyone. Sharding the map reduces that and is not worth the complexity at this size. A thread that panics while it holds the lock poisons it, and the handle decides whether to propagate the panic or recover the data. The store changes in one step after the clock has run, so the data is still consistent after a panic. The lesson therefore recovers the guard from a poisoned lock, and `shared_store_survives_a_panicking_thread` requires it.
- **Builds on:** 9 (the `SET EX` command). The public API of `SharedStore` does not change, so `kv.rs` and the earlier tests stay as they are and the lesson stays small.

### 11. Sweep expired keys and stop cleanly

- **Objective:** `Sweeper::start(store: SharedStore, interval: Duration) -> Sweeper` starts a thread that removes expired keys on an interval, and `Sweeper::stop(self)` returns only after the thread has finished.
- **Owned files:** `src/store.rs` (starts from the lesson 8 solution plus `pub mod sweeper;`, adds `Store::remove_expired`), `src/store/sweeper.rs` (stub), `src/store/shared.rs` (starts from the lesson 10 solution, adds `SharedStore::remove_expired`), `tests/store_sweeper.rs`.
- **Tests:** `sweep_removes_expired_keys`, `sweep_keeps_live_keys`, `sweep_with_a_zero_interval_still_works_and_stops`, `sweep_stops_on_stop`, `sweep_stops_on_drop`. The stop tests check that the thread has finished by watching that its clone of the store is released. The tests pass an interval of 10 ms and a store with a manual clock, advance the clock past the deadline and wait for the sweep with a bounded polling loop, so they neither sleep for long nor depend on the system clock.
- **Trade-off:** a periodic sweep bounds memory held by dead keys, but it holds the write lock while it scans and adds latency for commands. Scanning in small batches trades sweep speed for shorter pauses. The stop signal is a channel the thread waits on with `recv_timeout`, so it wakes at once on stop instead of after a full interval. Implementing `Drop` for the handle means a forgotten `stop` cannot leak the thread.
- **Builds on:** 10 (the shared store) and 8 (the clock and deadlines). Closes the course: a server that parses, serves, stores and expires.

## Difficulty review

Review of the lessons against this plan and [goal.md](../goal.md) (issue #182, updated for the split of lesson 8 in #229), modelled on the [Go review](lesson-plan-go.md#difficulty-review). Method: front matter, reference solutions (`wc -l` of the `.rs` files under `src/` of the solution, blank lines included), the lines a learner writes (`diff -r starter/NN/src solutions/NN/src | grep -c '^>'`), tests, `hints` and `failureExplanations` of each lesson, a check that every test function has a `failureExplanations` entry, and the output of `make lint-content` and `make replay`. "Concept" is the one new idea the learner has to hold, besides code they already know. "Owned" counts `ownedFiles`.

| # | New concept | Solution lines | Learner writes | Owned | Tests | Hints | Explanations | Minutes | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `Result`, error enum, `&str` borrowed from the input | 42 | 3 | 2 | 2 | 3 | 2 | 5 | Fine. The smallest lesson on purpose. The error enum is in the starter. |
| 2 | Length-prefixed bulk string, `Option` | 78 | 25 | 3 | 7 | 3 | 7 | 5 | Fine. Builds on the CRLF split of lesson 1. |
| 3 | `BufRead` as a bound, `?` with `From`, owned `Vec<u8>` | 117 | 63 | 3 | 7 | 4 | 7 | 5 | Largest jump of the protocol part: three small Rust ideas in one function. They arrive together because the reader needs all three, and the pieces (header line, then bulk strings) are lesson 2 repeated. Kept as one lesson. Its dense third hint is split in two. |
| 4 | Writing to a `Write`, a `Reply` enum | 98 | 30 | 3 | 7 | 4 | 7 | 5 | Fine. Mirrors the read side and repeats the trait bound of lesson 3. |
| 5 | `thread::spawn` with `move`, `Arc<dyn Fn>` | 63 | 39 | 3 | 4 | 4 | 4 | 5 | Fine. Threads, `move` and the trait object are one idea, a handler shared by threads. The learner writes little because the `Handler` type is in the starter. |
| 6 | Command table (`HashMap` of boxed closures) | 149 | 24 | 3 | 6 | 4 | 6 | 5 | Fine. Boxed closures reuse the trait object of lesson 5. |
| 7 | `Store`, `&mut self`, `Mutex` behind `SharedStore` | 189 | 25 | 7 | 6 | 4 | 6 | 5 | Fine. Seven owned files, but most are stubs the learner fills with a few lines. One idea: state, and why the compiler asks for a lock. |
| 8 | A `Clock` trait, deadlines and lazy expiry in the store | 221 | 36 | 3 | 4 | 5 | 4 | 5 | Fine. The learner writes the two clocks (`SystemClock` and `ManualClock`), both `with_clock` constructors, `is_expired`, `set_ex` and one line in the shared handle, 36 lines, about 30 of them code (#260). The solution size counts the files of lesson 7 that lesson 8 repeats, so it overstates the work. The idea is one: a key with a time to live and a clock that tests move by hand. |
| 9 | Parsing `EX seconds` in the command layer | 56 | 31 | 2 | 4 | 4 | 4 | 5 | Fine. One file and four tests on one function: the new `SET` arm, `str::parse` with a range check and the error replies. It builds on `set_ex` of lesson 8. |
| 10 | `RwLock` and lock poisoning | 68 | 20 | 2 | 5 | 4 | 5 | 5 | Fine. Small edit of existing code, so it recovers time after lesson 9. The `Mutex` starter already passes three of the five tests, which is intended: `Mutex` is correct, and two tests (readers meet, a panic poisons the lock) need the `RwLock`. The lesson text says so. |
| 11 | `Drop`, `recv_timeout` and joining a thread | 219 | 28 | 4 | 5 | 4 | 5 | 5 | Fine. One new lifecycle idea on top of the shared store. |

Findings and changes:

- Every step adds one new idea. The order of the plan holds: strings and bytes (1 to 4), network (5, 6), state and time (7, 8), shared state and threads (9, 10). Lessons 3 and 5 combine two or three Rust features that cannot be taught apart, and the concept table lists them.
- All lessons declare 5 minutes. Lesson 3 (63 lines to write) is the one to watch once learner timings exist ([metrics.md](metrics.md)). Lesson 1 is the shortest and has the fewest lines to write.
- Lesson 3 had three hints, as lessons 1 and 2 do, but it has far more to write than they do and lessons 4 to 10 have four. Its last hint held two steps. The review split it into a hint for `From` and the length parse, and a hint for the bounded read.
- Every test function in `tests/` has a `failureExplanations` entry, and every lesson has the trade-off section this plan requires, so the review added none.
- The test lists of lessons 2 to 6 in this plan were shorter than the tests that were merged. The review synced them. It also fixed a doubled sentence about `SharedStore` in lesson 7.
- Lesson 8 was the heaviest lesson: 277 solution lines, 8 tests and four files changed against a declared 5 minutes. Decision on #213: the ten lessons of the MVP were a scope estimate, so it is split in two (#229). Lesson 8 now holds the store (deadlines, clock, lazy expiry on `GET`, 4 tests) and lesson 9 the `SET key value EX seconds` parsing in the command layer (4 tests). Later lessons, the quiz, the flashcards and the review files are renumbered. Lesson ids are unchanged, and the new store lesson has the new id `rust-redis-08-store-deadlines-and-lazy-expiry`, so the id `rust-redis-08-expire-keys-with-set-ex` now belongs to lesson 9, and lessons 10 and 11 keep `rust-redis-09-share-the-store-between-threads` and `rust-redis-10-sweep-expired-keys`. The clock was in the starter at first and the learner wrote about 4 lines. #260 moved `SystemClock`, `ManualClock` and the two `with_clock` constructors into the lesson work, which makes it about 36 lines and adds two hints, so it is no longer the thin lesson. The quiz and the flashcards each got two entries for the split halves (`checked_add` on the deadline and the syntax error of other `SET` shapes).
- Not changed: no other lesson is split or merged, because no other jump was found that needs it.

## Checks before the lessons are written

- `make lint-docs` passes for this page.
- Each lesson issue links its row here and, per [definition-of-ready.md](definition-of-ready.md), requires `make lint-content` and the replay with the reference solutions of all earlier lessons.
