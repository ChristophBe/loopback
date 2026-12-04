---
id: go-redis-08-expire-keys-with-set-ex
type: lesson
language: go
project: redis-server
order: 8
title: Expire keys lazily with a clock
minutes: 5
xp: 90
ownedFiles:
  - store/store.go
  - store/expiry.go
  - store/expiry_test.go
referenceSolution: solutions/08-expire-keys-with-set-ex
starterFiles: starter/08-expire-keys-with-set-ex
testFiles: tests/08-expire-keys-with-set-ex
hints:
  - 'Add `deadlines map[string]time.Time` and `now func() time.Time` to `Store`. Only keys that expire get a deadline. `NewWithClock` in `store/expiry.go` creates both maps, and `New` calls it with `time.Now`.'
  - '`SetEx` stores the value and `s.now().Add(ttl)` as the deadline. `Set` must `delete(s.deadlines, key)`, or an old deadline would remove the new value.'
  - 'A key is expired when `!s.now().Before(deadline)`: the deadline itself already counts. Put that check in a small method `expired(key)`.'
  - '`Get` returns `"", false` when the key is missing or `s.expired(key)`. Do not delete the key there: `Len` keeps counting it until lesson 11 adds a sweep.'
failureExplanations:
  TestSetWithExpiry: '`SetEx(key, value, ttl)` must keep the value readable until the deadline. Store `s.now().Add(ttl)` and let `Get` compare it with `s.now()`. A key without `SetEx` has no deadline.'
  TestGetAfterExpiry: 'A key is gone at its deadline, not one tick later: `Get` returns `"", false` when `!now.Before(deadline)`. A ttl of zero or less expires the key at once.'
  TestSetWithoutExpiryClearsTTL: 'A plain `Set` replaces the value and the deadline. Delete the old deadline, or the new value disappears when the old one would have expired. A second `SetEx` replaces the deadline too.'
---

## Objective

Give the store a clock and deadlines, and hide keys whose time is up when they are read.

## Instructions

Edit `store/store.go` and `store/expiry.go`. The command layer follows in lesson 9.

- `store.NewWithClock(now)` returns a store that reads the time from `now`. `store.New()` uses `time.Now`. The tests pass a fake clock, so they never sleep.
- `SetEx(key, value, ttl)` stores the value and a deadline `ttl` from now. A `ttl` of zero or less expires the key at once.
- A key is expired when the time is at or after its deadline. `Get` returns `"", false` for it. `Len` still counts it until lesson 11 removes it.
- `Set` clears the deadline of the key.

## Trade-off: lazy expiry with a clock function

Checking the deadline when a key is read costs nothing for keys that nobody reads, and no timer runs. The price is that an expired key that is never read stays in memory. Lesson 11 adds a sweep for that. The store takes the time from a function instead of calling `time.Now` directly, so a test can move the time by hand and never has to sleep.
