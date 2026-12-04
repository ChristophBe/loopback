---
id: go-redis-08-expire-keys-with-set-ex
type: lesson
language: go
project: redis-server
order: 8
title: Expire keys with SET EX
minutes: 5
xp: 90
ownedFiles:
  - store/store.go
  - store/expiry.go
  - store/expiry_test.go
  - server/kv.go
  - server/kv_test.go
referenceSolution: solutions/08-expire-keys-with-set-ex
starterFiles: starter/08-expire-keys-with-set-ex
testFiles: tests/08-expire-keys-with-set-ex
hints:
  - 'Add `deadlines map[string]time.Time` and `now func() time.Time` to `Store`. Only keys that expire get a deadline. `NewWithClock` in `store/expiry.go` creates both maps, and `New` calls it with `time.Now`.'
  - '`SetEx` stores the value and `s.now().Add(ttl)` as the deadline. `Set` must `delete(s.deadlines, key)`, or an old deadline would remove the new value.'
  - 'A key is expired when `!s.now().Before(deadline)`: the deadline itself already counts. `Get` returns `"", false` for an expired key.'
  - 'In `set`, accept 3 arguments, or 5 with `strings.EqualFold(args[3], "EX")`. Parse the seconds with `strconv.ParseInt(args[4], 10, 64)` and reject values below 1 or above `maxExpirySeconds` before you multiply by `time.Second`.'
failureExplanations:
  TestSetWithExpiry: '`SetEx(key, value, ttl)` must keep the value readable until the deadline. Store `s.now().Add(ttl)` and let `Get` compare it with `s.now()`. A key without `SetEx` has no deadline.'
  TestGetAfterExpiry: 'A key is gone at its deadline, not one tick later: `Get` returns `"", false` when `!now.Before(deadline)`. A ttl of zero or less expires the key at once.'
  TestSetWithoutExpiryClearsTTL: 'A plain `Set` replaces the value and the deadline. Delete the old deadline, or the new value disappears when the old one would have expired. A second `SetEx` replaces the deadline too.'
  TestSetExInvalidSeconds: 'Zero, negative, non-numeric, empty, fractional and huge seconds must get a short one-line `-ERR` reply, and the old value must stay. Check the range before you multiply by `time.Second`, because a huge number overflows `time.Duration`. Any other shape, such as `PX` or a missing number, is `ERR syntax error`. Do not copy the argument into the error.'
  TestGetCommand: 'The `GET` tests of lesson 7 still run. Keep `GET` and `SET` working.'
  TestSetCommand: 'The `SET` tests of lesson 7 still run. A plain `SET key value` must keep replying `+OK`, and `SET key` must be an error about the number of arguments.'
  TestKVDelegatesToDispatch: 'Commands other than `GET` and `SET`, an empty command and a huge name still go to `Dispatch`, so `PING` and `ECHO` keep working. Check the name length before `strings.ToUpper`, as `Dispatch` does.'
---

## Objective

Support `SET key value EX seconds` and hide keys whose time is up.

## Instructions

Edit `store/store.go` and `store/expiry.go` for the store, and `server/kv.go` for the command.

- `store.NewWithClock(now)` returns a store that reads the time from `now`. `store.New()` uses `time.Now`. The tests pass a fake clock, so they never sleep.
- `SetEx(key, value, ttl)` stores the value and a deadline `ttl` from now. A `ttl` of zero or less expires the key at once.
- A key is expired when the time is at or after its deadline. `Get` returns `"", false` for it. `Len` still counts it until lesson 10 removes it.
- `Set` clears the deadline of the key.
- `SET key value EX seconds` stores the value with a deadline. `EX` is case-insensitive. Seconds must be a whole number from 1 to `maxExpirySeconds`, otherwise reply `-ERR invalid expire time in 'set' command` and change nothing.
- Any other `SET` with more than two arguments, such as `SET k v PX 10` or `SET k v EX`, gets `-ERR syntax error`. `SET` with fewer than two arguments keeps the error about the number of arguments.
- Never put what the client sent into an error reply.

## Trade-off: lazy expiry with a clock function

Checking the deadline when a key is read costs nothing for keys that nobody reads, and no timer runs. The price is that an expired key that is never read stays in memory. Lesson 10 adds a sweep for that. The store takes the time from a function instead of calling `time.Now` directly, so a test can move the time by hand and never has to sleep.
