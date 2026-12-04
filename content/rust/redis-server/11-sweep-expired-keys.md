---
id: rust-redis-10-sweep-expired-keys
type: lesson
language: rust
project: redis-server
order: 11
title: Sweep expired keys and stop cleanly
minutes: 5
xp: 110
ownedFiles:
  - src/store.rs
  - src/store/shared.rs
  - src/store/sweeper.rs
  - tests/store_sweeper.rs
referenceSolution: solutions/11-sweep-expired-keys
starterFiles: starter/11-sweep-expired-keys
testFiles: tests/11-sweep-expired-keys
hints:
  - '`Store::remove_expired` reads the clock once, then `self.values.retain(|_, entry| !entry.is_expired(now))` keeps the live entries. Compare `self.values.len()` before and after to count.'
  - 'In `start`, `let (stop, stopped) = mpsc::channel::<()>();` makes the pair. The thread owns `stopped` and `store`, so spawn it with `move`. `Sweeper` keeps `stop` and the `JoinHandle`.'
  - '`stopped.recv_timeout(interval)` is the sleep and the stop signal in one. `Err(RecvTimeoutError::Timeout)` means the interval is over, so sweep. `Ok(())` and `Err(RecvTimeoutError::Disconnected)` mean stop, so `return`.'
  - 'Dropping the `Sender` disconnects the channel and wakes the thread. In `shutdown`, `drop(self.stop.take())`, then `if let Some(handle) = self.handle.take() { let _ = handle.join(); }`. `Option::take` leaves `None`, so a second call does nothing.'
failureExplanations:
  sweep_removes_expired_keys: 'The thread must call `remove_expired` on every interval, and `start` must return at once. A key without a deadline stays. If nothing is removed, check that the thread owns a clone of the store and that `Err(RecvTimeoutError::Timeout)` leads to the sweep.'
  sweep_keeps_live_keys: '`remove_expired` removes only entries whose deadline has passed. Keys with a later deadline and keys without one stay. Use `entry.is_expired(now)` and keep the rest.'
  sweep_with_a_zero_interval_still_works_and_stops: 'An interval of zero would make `recv_timeout` return at once, round after round, and the thread would spin while it holds the write lock. Raise it to `MIN_INTERVAL` with `interval.max(MIN_INTERVAL)`.'
  sweep_stops_on_stop: '`stop` must return only after the thread has finished. Drop the `Sender` so that `recv_timeout` wakes with `Disconnected`, then `join` the thread. The thread holds a clone of the store, so a thread that is still alive keeps the store alive.'
  sweep_stops_on_drop: 'A `Sweeper` that goes out of scope without `stop` must end its thread too. Implement `Drop` and call the same `shutdown`. Both `stop` and `drop` must wait for the thread.'
---

## Objective

`Sweeper::start(store, interval)` starts a thread that removes expired keys on an interval, and `Sweeper::stop` returns only after the thread has finished.

## Instructions

Implement `Store::remove_expired` in `src/store.rs` and `Sweeper` in `src/store/sweeper.rs`. `SharedStore::remove_expired` in `src/store/shared.rs` and the `pub mod sweeper;` line are there already.

- `remove_expired` removes every key whose deadline has passed and returns how many it removed. Keys without a deadline and keys that have not expired stay.
- `Sweeper::start(store, interval)` starts a thread that calls `store.remove_expired()` every `interval` and returns the handle at once. An `interval` below one millisecond counts as one millisecond.
- `Sweeper::stop(self)` ends the thread and returns after the thread has finished. The thread must not wake up once after the stop.
- Dropping a `Sweeper` without `stop` ends the thread in the same way, so a forgotten `stop` cannot leak it.

The tests use a `ManualClock` and a short interval, and wait for the sweep with a polling loop that has a generous limit, so they do not depend on the speed of the machine. Run `cargo test` to check your work.

### `Drop` and joining a thread

`thread::spawn` returns a `JoinHandle`. `join` waits for the thread to finish, so after it returns no code of the thread runs any more, and the handle it held to the store is gone. The thread waits on a channel with `recv_timeout`. When the `Sweeper` drops its `Sender`, the channel is closed and the wait ends at once with `Disconnected`, so a stop does not wait for the rest of an interval. `Drop` runs when a value goes out of scope, so `impl Drop for Sweeper` ends the thread on every path, including a panic in the code that owns the handle. `Option::take` moves the `Sender` and the `JoinHandle` out of `&mut self`, which `drop` and `join` need, because both consume their value.

### Trade-off: a periodic sweep

A sweep bounds the memory that dead keys hold, but it takes the write lock while it scans, so every command waits for it. The cost grows with the number of keys, and it grows even when nothing has expired. Scanning a small batch per round shortens each pause and makes the sweep slower to catch up. This lesson scans everything, which is fine at this size. `join` in `drop` also means that a thread stuck inside the sweep blocks the code that drops the handle.
