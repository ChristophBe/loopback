---
id: rust-redis-08-store-deadlines-and-lazy-expiry
type: lesson
language: rust
project: redis-server
order: 8
title: Store deadlines and lazy expiry
minutes: 5
xp: 85
ownedFiles:
  - src/store.rs
  - src/store/expiry.rs
  - src/store/shared.rs
  - tests/store_expiry.rs
referenceSolution: solutions/08-store-deadlines-and-lazy-expiry
starterFiles: starter/08-store-deadlines-and-lazy-expiry
testFiles: tests/08-store-deadlines-and-lazy-expiry
hints:
  - 'In `src/store/expiry.rs`, `impl Clock for SystemClock` has one method, and `now` returns `Instant::now()`. `ManualClock` already holds `start: Instant` and `elapsed: Arc<Mutex<Duration>>`. A clone copies the `Arc`, so every clone sees the same elapsed time. `advance` does `*self.elapsed.lock().expect("clock lock poisoned") += by`, and `now` returns `self.start + *self.elapsed.lock().expect("clock lock poisoned")`.'
  - '`Store::with_clock(clock)` is `Store { values: Default::default(), clock: Box::new(clock) }`. `SharedStore::with_clock(clock)` is `SharedStore { inner: Arc::new(Mutex::new(Store::with_clock(clock))) }`.'
  - 'An entry is expired when `self.deadline` is `Some(deadline)` and `now >= deadline`: `self.deadline.is_some_and(|deadline| now >= deadline)`. The deadline itself already counts as expired.'
  - '`set_ex` adds the ttl to the time of the clock: `self.clock.now().checked_add(ttl)`. `checked_add` returns `None` instead of panicking when the sum does not fit into an `Instant`, and `None` means no deadline. Call the clock before you change the map.'
  - 'In `SharedStore::set_ex`, take the lock and call `Store::set_ex`, as `set` does. `Store::set` already stores an entry without a deadline, so a plain `set` clears the old one.'
failureExplanations:
  set_with_expiry: 'Start with the compiler errors if the test does not build: the tests need `ManualClock::new`, `ManualClock::advance` and `clone` (clones must share one time through an `Arc<Mutex<Duration>>`), `Store::with_clock`, and `SystemClock` for `Store::new`. `set_ex(key, value, ttl)` must keep the value readable until the deadline. Store `clock.now() + ttl` as the deadline in an `Entry` and let `is_expired` compare it with the current time. A key without `set_ex` has no deadline and never expires.'
  get_after_expiry: 'A key is gone at its deadline, not one tick later: `is_expired` is true when `now >= deadline`. A ttl of zero expires the key at once. If the key never expires, check that `ManualClock::advance` really moves `now`. `len` still counts the key, because nothing removes it before lesson 11.'
  set_without_expiry_clears_ttl: 'A plain `set` replaces the value and the deadline, so it stores an `Entry` with `deadline: None`. A second `set_ex` replaces the deadline too. Do not insert only the value into the old entry.'
  set_ex_with_a_huge_ttl_does_not_panic: '`Instant + Duration` panics when the sum overflows. Use `checked_add` and treat `None` as no deadline.'
---

## Objective

Give the store keys with a deadline, and hide the keys whose time is up when they are read.

## Instructions

Edit `src/store/expiry.rs` for the clocks and the deadline, and `src/store/shared.rs` for the shared handle. `src/store.rs` already holds an `Entry` with an optional deadline, a boxed clock and the `Clock` trait in `expiry.rs`. The starter does not build until the clocks implement their traits, so `cargo test` first shows compiler errors.

- `SystemClock` is the real time: its `Clock::now` returns `Instant::now()`. `Store::new()` uses it.
- `ManualClock` is the test clock. `ManualClock::new()` starts at the current time and then stands still, `advance(by)` moves it, and every clone shares the same time through an `Arc<Mutex<Duration>>`. The tests move it by hand, so they never sleep.
- `Store::with_clock(clock)` and `SharedStore::with_clock(clock)` read the time from `clock`.
- `set_ex(key, value, ttl)` stores the value and a deadline `ttl` from now. A `ttl` of zero expires the key at once. A `ttl` so large that the deadline does not fit into an `Instant` means no deadline.
- A key is expired when the time is at or after its deadline. `get` returns `None` for it. `len` still counts it until lesson 11 removes it.
- `set` clears the deadline of the key.

The `SET` command does not change in this lesson: lesson 9 adds `EX` to it. `Store::new` and `SharedStore::new` keep working, so the tests of lesson 7 still pass. Run `cargo test` to check your work.

### Injecting a dependency with a trait

The store does not call `Instant::now` itself. It owns a `Box<dyn Clock>` and asks that. `Clock` is a trait with one method, so the store works with any type that implements it, and you write two of them: the real one and the one that stands still until `advance` is called. `with_clock` takes `impl Clock + 'static`, which means any owned clock that holds no borrowed data, and boxes it. `Clock` requires `Send + Sync`, so a store with a boxed clock can still move between threads.

### Trade-off: lazy expiry with a clock trait

Checking the deadline when a key is read costs nothing for keys that nobody reads, and no timer runs. The price is that an expired key that is never read stays in memory. Lesson 11 adds a sweep for that. The clock trait costs one more type and one dynamic call per read, and it buys tests that are fast and that never fail because a machine was slow.
