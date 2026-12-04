---
id: rust-redis-08-expire-keys-with-set-ex
type: lesson
language: rust
project: redis-server
order: 9
title: Expire keys with SET EX
minutes: 5
xp: 90
ownedFiles:
  - src/server/kv.rs
  - tests/server_kv_expiry.rs
referenceSolution: solutions/09-expire-keys-with-set-ex
starterFiles: starter/09-expire-keys-with-set-ex
testFiles: tests/09-expire-keys-with-set-ex
hints:
  - 'Add a second arm to the `match` in `SET`: `[_, key, value, option, seconds] if option.eq_ignore_ascii_case(b"EX")`. Call `store.set_ex(key.clone(), value.clone(), Duration::from_secs(seconds))` in it, as the first arm calls `store.set`.'
  - 'Turn the bytes into a number with `std::str::from_utf8(seconds).ok()?.parse::<u64>().ok()?` in a helper `parse_seconds(text: &[u8]) -> Option<u64>`. `?` on an `Option` returns `None` early, so every failed step ends in `None`.'
  - 'Parsing alone accepts `0` and huge numbers. Check the range `1..=MAX_EXPIRY_SECONDS` in the helper, for example `(1..=MAX_EXPIRY_SECONDS).contains(&seconds).then_some(seconds)`. A `None` from the helper is the `invalid expire time` reply, and the store stays unchanged.'
  - 'Put `[_, _, _, ..]` after the `EX` arm for the syntax error: it matches every other `SET` with three or more elements, including the command name. `SET` with fewer arguments never reaches it and keeps its error about the number of arguments.'
failureExplanations:
  set_command_with_ex: '`SET key value EX seconds` replies `OK`, and `GET` returns the null reply from the deadline on. `EX` is case-insensitive.'
  set_command_without_ex_clears_the_ttl: 'A `SET key value` without `EX` must call `store.set`, which replaces the deadline too. The value must still be there after the old deadline.'
  set_ex_invalid_seconds: 'Zero, negative, non-numeric, empty, fractional and huge seconds must get a short one-line `ERR invalid expire time` reply, and the old value must stay. `str::parse::<u64>` rejects all but the numbers that are too large: check the range as well. Do not copy the argument into the error.'
  set_with_another_shape_is_a_syntax_error: 'Any `SET` with more than two arguments that is not `SET key value EX seconds`, such as `PX 10`, a missing number or a sixth argument, is `ERR syntax error`. `SET` with fewer arguments keeps the error about the number of arguments.'
---

## Objective

Support `SET key value EX seconds` in the `SET` command and reject every other shape with a short error.

## Instructions

Edit `src/server/kv.rs`. The store from lesson 8 already has `set_ex`, so this lesson only parses the command.

- `SET key value EX seconds` stores the value with a deadline through `store.set_ex`. `EX` is case-insensitive. The seconds must be a whole number from 1 to `MAX_EXPIRY_SECONDS`. Otherwise reply `ERR invalid expire time in 'set' command` and change nothing.
- Any other `SET` with more than two arguments, such as `SET k v PX 10` or `SET k v EX`, gets `ERR syntax error`. `SET` with fewer than two arguments keeps the error about the number of arguments.
- A plain `SET key value` still replaces the deadline of the key.
- Never put what the client sent into an error reply.

Run `cargo test` to check your work. The tests use a `ManualClock`, so they do not sleep.

### Parsing at the edge of the program

Text from a client is bytes, and the store wants a number. `str::from_utf8` turns the bytes into text and `str::parse` turns the text into a number. Both return a `Result`, and a helper that returns `Option` lets `?` end the function at the first failure. Parsing alone does not make a value safe: `0` and `9223372036854775807` are valid `u64` values, but not valid seconds, so the helper checks the range as well. The error reply says what is wrong and not what the client sent.

### Trade-off: a `match` on the argument shape

A slice pattern such as `[_, key, value, option, seconds]` shows every accepted shape in one place and the compiler checks that the arms fit. The price is that each new option, such as `PX` or `NX`, needs another arm and the arms start to overlap. A parser that reads options in a loop scales better and is more code than two options need.
