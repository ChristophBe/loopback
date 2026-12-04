---
id: go-redis-10-sweep-expired-keys
type: lesson
language: go
project: redis-server
order: 11
title: Sweep expired keys and stop cleanly
minutes: 5
xp: 110
ownedFiles:
  - store/sweeper.go
  - store/sweeper_test.go
referenceSolution: solutions/11-sweep-expired-keys
starterFiles: starter/11-sweep-expired-keys
testFiles: tests/11-sweep-expired-keys
hints:
  - '`Sweep` takes the write lock and loops over `s.deadlines`. Deleting from a map while you range over it is allowed in Go. Remove the key from both maps and count it.'
  - 'Reuse `s.expired(key)` for the check. `Sweep` already holds the lock, so it must not call `Get`.'
  - 'In the goroutine, `select` on `ctx.Done()` and `ticker.C`. Create the ticker with `time.NewTicker(interval)` and `defer ticker.Stop()`.'
  - 'Close the `done` channel with `defer close(done)` as the first line of the goroutine, so the caller can wait until the goroutine has really stopped. `time.NewTicker` panics for an interval of zero or less: handle that case first.'
failureExplanations:
  TestSweepRemovesExpiredKeys: 'The goroutine must call `Sweep` on every tick. Make sure `StartSweeper` returns at once with the channel and the loop runs in its own goroutine. A key without a deadline must stay.'
  TestSweepKeepsLiveKeys: '`Sweep` removes only keys whose deadline has passed, from `values` and from `deadlines`, and returns how many it removed. Keys with a later deadline and keys without one stay. Use `s.expired(key)`.'
  TestSweepStopsOnCancel: 'When `ctx` is cancelled the goroutine must return, and `done` must be closed. Select on `ctx.Done()` in the loop and stop the ticker. A loop that only waits for the ticker never stops.'
  TestSweeperWithoutInterval: '`time.NewTicker` panics for an interval of zero or less. Return a closed channel before you create the ticker.'
---

## Objective

Remove expired keys on an interval from a goroutine that stops when its context is cancelled.

## Instructions

Implement `Sweep` and `StartSweeper` in `store/sweeper.go`.

- `s.Sweep()` removes every key whose deadline has passed, from both maps, and returns how many keys it removed. Keys without a deadline and keys that have not expired stay.
- `s.StartSweeper(ctx, interval)` starts a goroutine that calls `Sweep` every `interval` and returns a channel. The goroutine returns when `ctx` is cancelled, stops its ticker and closes the channel.
- An `interval` of zero or less starts no goroutine and returns a closed channel.
- `StartSweeper` returns at once. The caller keeps the cancel function of the context.

The tests use the fake clock and wait with a generous timeout, so they do not depend on the speed of the machine. Run them with the race detector:

```text
go test -race ./...
```

## Trade-off: a periodic sweep

A sweep bounds the memory that dead keys hold, but it holds the write lock while it scans, so every command waits for it. The cost grows with the number of keys that have a deadline. Scanning a small batch per tick shortens each pause and makes the sweep slower to catch up. This lesson scans everything, which is fine at this size.
