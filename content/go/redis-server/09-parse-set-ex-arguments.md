---
id: go-redis-09-parse-set-ex-arguments
type: lesson
language: go
project: redis-server
order: 9
title: Parse SET with EX
minutes: 5
xp: 90
ownedFiles:
  - server/kv.go
  - server/kv_test.go
referenceSolution: solutions/09-parse-set-ex-arguments
starterFiles: starter/09-parse-set-ex-arguments
testFiles: tests/09-parse-set-ex-arguments
hints:
  - 'In `set`, return the argument count error for fewer than 3 arguments and keep `kv.store.Set` for exactly 3. Any longer command must be `SET key value EX seconds`: 5 arguments and `strings.EqualFold(args[3], "EX")`. Everything else is `ERR syntax error`.'
  - 'Parse the seconds with `strconv.ParseInt(args[4], 10, 64)`. It rejects empty text, fractions, spaces and numbers that do not fit in 64 bits.'
  - 'Reject values below 1 or above `maxExpirySeconds` before you multiply by `time.Second`, because a huge number overflows `time.Duration`. Define `maxExpirySeconds` as `math.MaxInt64 / int64(time.Second)`.'
  - 'Call `kv.store.SetEx(args[1], args[2], time.Duration(seconds)*time.Second)` and reply `okReply()`. Reply with a fixed text and never copy the argument into the error.'
failureExplanations:
  TestGetAfterExpiry: '`SET key value EX seconds` must call `SetEx` with `seconds` as a duration, so `GET` finds the key until the deadline and the null bulk string after it. `EX` is case-insensitive.'
  TestSetWithoutExpiryClearsTTL: 'A plain `SET key value` must call `Set`, which removes the deadline of an earlier `SET ... EX`. Do not route it through `SetEx`.'
  TestSetExInvalidSeconds: 'Zero, negative, non-numeric, empty, fractional and huge seconds must get a short one-line `-ERR` reply, and the old value must stay. Check the range before you multiply by `time.Second`, because a huge number overflows `time.Duration`. Any other shape, such as `PX` or a missing number, is `ERR syntax error`. Do not copy the argument into the error.'
  TestGetCommand: 'The `GET` tests of lesson 7 still run. Keep `GET` and `SET` working.'
  TestSetCommand: 'The `SET` tests of lesson 7 still run. A plain `SET key value` must keep replying `+OK`, and `SET key` must be an error about the number of arguments.'
  TestKVDelegatesToDispatch: 'Commands other than `GET` and `SET`, an empty command and a huge name still go to `Dispatch`, so `PING` and `ECHO` keep working. Check the name length before `strings.ToUpper`, as `Dispatch` does.'
---

## Objective

Support `SET key value EX seconds` in the command layer and reject every other extra argument with a short error.

## Instructions

Edit `server/kv.go`. The store of lesson 8 already has `SetEx`.

- `SET key value EX seconds` stores the value with a deadline. `EX` is case-insensitive. Seconds must be a whole number from 1 to `maxExpirySeconds`, otherwise reply `-ERR invalid expire time in 'set' command` and change nothing.
- A plain `SET key value` still calls `Set`, so it clears an earlier deadline.
- Any other `SET` with more than two arguments, such as `SET k v PX 10` or `SET k v EX`, gets `-ERR syntax error`. `SET` with fewer than two arguments keeps the error about the number of arguments.
- Never put what the client sent into an error reply.

## Trade-off: reject what you do not know

The command accepts exactly the shapes it understands and answers every other shape with a syntax error. Ignoring an unknown option such as `PX` would silently store a key that never expires, and the client would not notice. Strict parsing costs a few more lines and a test per shape, and it keeps a later option from changing the meaning of a command that already works.
