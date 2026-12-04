---
id: rust-redis-09-share-the-store-between-threads
type: lesson
language: rust
project: redis-server
order: 9
title: Share the store between threads
minutes: 5
xp: 100
ownedFiles:
  - src/store/shared.rs
  - tests/store_concurrent.rs
referenceSolution: solutions/09-share-the-store-between-threads
starterFiles: starter/09-share-the-store-between-threads
testFiles: tests/09-share-the-store-between-threads
hints:
  - 'Change the field to `Arc<RwLock<Store>>` and `with_clock` to `RwLock::new(Store::with_clock(clock))`. `use std::sync::RwLock` replaces `Mutex`.'
  - '`self.inner.read()` returns a guard that gives `&Store`, and `self.inner.write()` a guard that gives `&mut Store`. `get`, `len` and `is_empty` only read. `set` and `set_ex` write.'
  - 'Both calls return a `Result` that is an error when another thread panicked while it held the lock. The error still carries the guard. `unwrap_or_else(PoisonError::into_inner)` takes the guard out of it.'
  - 'Put the two calls into helpers `read` and `write`, as `lock` was. `RwLockReadGuard<''_, Store>` and `RwLockWriteGuard<''_, Store>` are the return types.'
failureExplanations:
  shared_store_concurrent_set_get: 'Several threads call `set`, `get` and `len` at once. Every access to the store must go through the lock, `read` for `get`, `len` and `is_empty` and `write` for `set` and `set_ex`.'
  shared_store_concurrent_expiry: '`set_ex` writes and `get` reads while other threads do the same. Use the write lock in `set_ex` and the read lock in `get`. The deadlines are only checked, never changed, by a read.'
  shared_store_clone_sees_writes: 'A clone of the handle must point to the same store. Keep the `Arc` and clone the `Arc`, not the `Store`.'
  shared_store_readers_do_not_block_each_other: 'Two `get` calls must be able to run at the same time. A `Mutex` lets only one thread in, so the second reader waits for the first and they never meet. Use `RwLock` and take `self.inner.read()` in `get`.'
  shared_store_survives_a_panicking_thread: 'A thread that panics while it holds the write lock poisons it, and `write()` returns an error from then on. The map is still consistent, because the clock runs before the store changes. Recover the guard with `unwrap_or_else(PoisonError::into_inner)` in `read` and `write`, so one broken connection does not take the whole server down.'
---

## Objective

Change the inside of `SharedStore` from a `Mutex` to an `RwLock`, so that parallel `GET` calls run together.

## Instructions

Edit `src/store/shared.rs`. The public methods of `SharedStore` stay as they are, so `src/server/kv.rs` and the tests of lessons 7 and 8 do not change.

- Replace the `Mutex` by an `RwLock`. `get`, `len` and `is_empty` take the read lock, and `set` and `set_ex` take the write lock.
- Add the helpers `read` and `write` and use them in every method.
- A poisoned lock does not stop the server. Take the guard out of the error with `PoisonError::into_inner`.
- Keep the behavior of lessons 7 and 8: their tests run too.

Run `cargo test` to check your work. Most tests of this lesson also pass with a `Mutex`, because a `Mutex` is correct. Two tests need the `RwLock`: one has two readers meet inside the store, and one lets a thread panic while it holds the write lock.

### `RwLock` and lock poisoning

An `RwLock` lets any number of readers in, or one writer, never both. The guards that `read` and `write` return unlock the lock when they are dropped, so no code path can forget to. If a thread panics while it holds the write lock, the lock is poisoned: later calls return an `Err`, so that nobody works on data that a panic may have left half-changed. Here the store changes in one step after the clock has run, so the data is fine, and the handle recovers it. A different store could instead let the panic spread. That is a decision about your data, and the compiler does not make it for you.

### Trade-off: one lock around the whole map

One `RwLock` around the whole map is easy to prove correct, and reads run in parallel. The price is that a writer blocks everyone while it works. Splitting the map into shards, each with its own lock, reduces that, but it is more code and not worth it at this size. A read lock also does not help when most calls write, because the bookkeeping of an `RwLock` costs a little more than a `Mutex`.
