---
id: go-redis-09-make-the-store-concurrent
type: lesson
language: go
project: redis-server
order: 10
title: Make the store safe for concurrent use
minutes: 5
xp: 100
ownedFiles:
  - store/store.go
  - store/expiry.go
  - store/race_test.go
referenceSolution: solutions/10-make-the-store-concurrent
starterFiles: starter/10-make-the-store-concurrent
testFiles: tests/10-make-the-store-concurrent
hints:
  - 'Add a `mu sync.RWMutex` field to `Store`. Writers call `s.mu.Lock()` and readers `s.mu.RLock()`. Write `defer s.mu.Unlock()` on the next line, so no return path forgets it.'
  - '`Set` and `SetEx` write, so they take the write lock. `Get` and `Len` only read, so they take the read lock and can run in parallel.'
  - '`expired` is called from `Get`, which already holds the lock. Do not lock inside `expired`: a second `RLock` on the same goroutine can deadlock when a writer is waiting.'
  - 'Run `go test -race ./store`. The race detector names the two lines that touch the same map without a lock.'
failureExplanations:
  TestStoreConcurrentSetGet: 'Several goroutines call `Set`, `Get` and `Len` at once. Guard `values` and `deadlines` with one `sync.RWMutex`: `Lock` in `Set`, `RLock` in `Get` and `Len`. Run `go test -race`. A Go map that is written from two goroutines crashes the program.'
  TestStoreConcurrentExpiry: '`SetEx` writes both maps and `Get` reads both, while the clock moves. Take the write lock in `SetEx` and the read lock in `Get`, and do not lock again in `expired`.'
---

## Objective

Protect the store with a `sync.RWMutex` so that parallel `GET` and `SET` calls pass `go test -race`.

## Instructions

Edit `store/store.go` and `store/expiry.go`.

- Add a `sync.RWMutex` to `Store` and guard every access to `values` and `deadlines`.
- `Set` and `SetEx` take the write lock. `Get` and `Len` take the read lock.
- A helper that is called with the lock held, such as `expired`, does not lock itself.
- Keep the behavior of lessons 7 and 8: their tests run too.

Run the tests with the race detector:

```text
go test -race ./...
```

Without `-race` a missing lock may go unnoticed. With it, the test fails and names the lines.

## Trade-off: one lock around the whole map

One `RWMutex` around the map is easy to prove correct, and readers run in parallel. The price is that a writer blocks everyone. Splitting the map into shards, each with its own lock, reduces that, but it is more code and not worth it at this size.
