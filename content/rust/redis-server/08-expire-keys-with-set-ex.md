---
id: rust-redis-08-expire-keys-with-set-ex
type: lesson
language: rust
project: redis-server
order: 8
title: Expire keys with SET EX
minutes: 5
xp: 90
ownedFiles:
  - src/store.rs
  - src/store/expiry.rs
  - src/store/shared.rs
  - src/server/kv.rs
  - tests/store_expiry.rs
  - tests/server_kv_expiry.rs
referenceSolution: solutions/08-expire-keys-with-set-ex
starterFiles: starter/08-expire-keys-with-set-ex
testFiles: tests/08-expire-keys-with-set-ex
hints:
  - 'An entry is expired when `self.deadline` is `Some(deadline)` and `now >= deadline`: `self.deadline.is_some_and(|deadline| now >= deadline)`. The deadline itself already counts as expired.'
  - '`set_ex` adds the ttl to the time of the clock: `self.clock.now().checked_add(ttl)`. `checked_add` returns `None` instead of panicking when the sum does not fit into an `Instant`, and `None` means no deadline. Call the clock before you change the map.'
  - 'In `SharedStore::set_ex`, take the lock and call `Store::set_ex`, as `set` does. `Store::set` already stores an entry without a deadline, so a plain `SET` clears the old one.'
  - 'Add a second arm to the `match` in `SET`: `[_, key, value, option, seconds] if option.eq_ignore_ascii_case(b"EX")`. Turn the bytes into a number with `std::str::from_utf8(seconds).ok()?.parse::<u64>().ok()?` in a helper that returns `Option<u64>`, and check the range `1..=MAX_EXPIRY_SECONDS`. `[_, _, _, ..]` after it is the syntax error.'
failureExplanations:
  set_with_expiry: '`set_ex(key, value, ttl)` must keep the value readable until the deadline. Store `clock.now() + ttl` as the deadline in an `Entry` and let `is_expired` compare it with the current time. A key without `set_ex` has no deadline and never expires.'
  get_after_expiry: 'A key is gone at its deadline, not one tick later: `is_expired` is true when `now >= deadline`. A ttl of zero expires the key at once. `len` still counts the key, because nothing removes it before lesson 10.'
  set_without_expiry_clears_ttl: 'A plain `set` replaces the value and the deadline, so it stores an `Entry` with `deadline: None`. A second `set_ex` replaces the deadline too. Do not insert only the value into the old entry.'
  set_ex_with_a_huge_ttl_does_not_panic: '`Instant + Duration` panics when the sum overflows. Use `checked_add` and treat `None` as no deadline.'
  set_command_with_ex: '`SET key value EX seconds` replies `OK`, and `GET` returns the null reply from the deadline on. `EX` is case-insensitive.'
  set_command_without_ex_clears_the_ttl: 'A `SET key value` without `EX` must call `store.set`, which replaces the deadline too. The value must still be there after the old deadline.'
  set_ex_invalid_seconds: 'Zero, negative, non-numeric, empty, fractional and huge seconds must get a short one-line `ERR invalid expire time` reply, and the old value must stay. `str::parse::<u64>` rejects all but the numbers that are too large: check the range as well. Do not copy the argument into the error.'
  set_with_another_shape_is_a_syntax_error: 'Any `SET` with more than two arguments that is not `SET key value EX seconds`, such as `PX 10`, a missing number or a sixth argument, is `ERR syntax error`. `SET` with fewer arguments keeps the error about the number of arguments.'
---

## Objective

Support `SET key value EX seconds` and hide keys whose time is up.

## Instructions

Edit `src/store/expiry.rs` for the deadline, `src/store/shared.rs` for the shared handle and `src/server/kv.rs` for the command. `src/store.rs` already holds an `Entry` with an optional deadline and a clock.

- `Store::with_clock(clock)` and `SharedStore::with_clock(clock)` read the time from `clock`. `Store::new()` uses `SystemClock`. The tests pass a `ManualClock` and move it by hand, so they never sleep. `Clock`, `SystemClock` and `ManualClock` are there already.
- `set_ex(key, value, ttl)` stores the value and a deadline `ttl` from now. A `ttl` of zero expires the key at once. A `ttl` so large that the deadline does not fit into an `Instant` means no deadline.
- A key is expired when the time is at or after its deadline. `get` returns `None` for it. `len` still counts it until lesson 10 removes it.
- `set` clears the deadline of the key.
- `SET key value EX seconds` stores the value with a deadline. `EX` is case-insensitive. The seconds must be a whole number from 1 to `MAX_EXPIRY_SECONDS`. Otherwise reply `ERR invalid expire time in 'set' command` and change nothing.
- Any other `SET` with more than two arguments, such as `SET k v PX 10` or `SET k v EX`, gets `ERR syntax error`. `SET` with fewer than two arguments keeps the error about the number of arguments.
- Never put what the client sent into an error reply.

`Store::new` and `SharedStore::new` keep working, so the tests of lesson 7 still pass. Run `cargo test` to check your work.

### Injecting a dependency with a trait

The store does not call `Instant::now` itself. It owns a `Box<dyn Clock>` and asks that. `Clock` is a trait with one method, so the store works with any type that implements it, and a test hands in a clock that stands still until `advance` is called. `with_clock` takes `impl Clock + 'static`, which means any owned clock that holds no borrowed data, and boxes it. `Clock` requires `Send + Sync`, so a store with a boxed clock can still move between threads. The `str::parse` call in the command is the same idea at the edge of the program: text from outside is turned into a number, and a failure becomes an error reply.

### Trade-off: lazy expiry with a clock trait

Checking the deadline when a key is read costs nothing for keys that nobody reads, and no timer runs. The price is that an expired key that is never read stays in memory. Lesson 10 adds a sweep for that. The clock trait costs one more type and one dynamic call per read, and it buys tests that are fast and that never fail because a machine was slow.
