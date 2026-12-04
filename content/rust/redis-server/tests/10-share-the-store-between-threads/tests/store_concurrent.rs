use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use redis_server::store::expiry::{Clock, ManualClock};
use redis_server::store::shared::SharedStore;

const THREADS: usize = 8;
const KEYS_PER_THREAD: usize = 200;

fn key(thread: usize, i: usize) -> Vec<u8> {
    format!("key-{thread}-{i}").into_bytes()
}

#[test]
fn shared_store_concurrent_set_get() {
    let store = SharedStore::new();
    let handles: Vec<_> = (0..THREADS)
        .map(|t| {
            let store = store.clone();
            thread::spawn(move || {
                for i in 0..KEYS_PER_THREAD {
                    let value = format!("value-{t}-{i}").into_bytes();
                    store.set(key(t, i), value.clone());
                    assert_eq!(store.get(&key(t, i)), Some(value));
                }
            })
        })
        .collect();
    for handle in handles {
        handle.join().expect("a writer thread panicked");
    }
    assert_eq!(store.len(), THREADS * KEYS_PER_THREAD);
    assert_eq!(store.get(&key(3, 7)), Some(b"value-3-7".to_vec()));
}

#[test]
fn shared_store_concurrent_expiry() {
    let clock = ManualClock::new();
    let store = SharedStore::with_clock(clock.clone());
    let handles: Vec<_> = (0..THREADS)
        .map(|t| {
            let store = store.clone();
            thread::spawn(move || {
                for i in 0..KEYS_PER_THREAD {
                    store.set_ex(key(t, i), b"v".to_vec(), Duration::from_secs(10));
                    assert_eq!(store.get(&key(t, i)), Some(b"v".to_vec()));
                }
            })
        })
        .collect();
    for handle in handles {
        handle.join().expect("a writer thread panicked");
    }
    clock.advance(Duration::from_secs(10));
    for t in 0..THREADS {
        assert_eq!(store.get(&key(t, 0)), None);
    }
    assert_eq!(store.len(), THREADS * KEYS_PER_THREAD);
}

#[test]
fn shared_store_clone_sees_writes() {
    let store = SharedStore::new();
    let other = store.clone();
    store.set(b"k".to_vec(), b"v".to_vec());
    assert_eq!(other.get(b"k"), Some(b"v".to_vec()));
    other.set(b"k".to_vec(), b"w".to_vec());
    assert_eq!(store.get(b"k"), Some(b"w".to_vec()));
}

/// A clock whose `now` waits until a second caller is inside `now` too, for at most ten seconds.
/// `get` asks the clock while it holds its lock, so two readers can only meet if the lock lets
/// them in together.
#[derive(Clone, Debug)]
struct Rendezvous {
    clock: ManualClock,
    arrived: Arc<(Mutex<usize>, Condvar)>,
    met: Arc<AtomicUsize>,
}

impl Clock for Rendezvous {
    fn now(&self) -> Instant {
        let (count, wake) = &*self.arrived;
        let mut count = count.lock().unwrap();
        *count += 1;
        wake.notify_all();
        let (_count, result) = wake
            .wait_timeout_while(count, Duration::from_secs(10), |count| *count < 2)
            .unwrap();
        if !result.timed_out() {
            self.met.fetch_add(1, Ordering::SeqCst);
        }
        self.clock.now()
    }
}

#[test]
fn shared_store_readers_do_not_block_each_other() {
    let clock = Rendezvous {
        clock: ManualClock::new(),
        arrived: Arc::new((Mutex::new(0), Condvar::new())),
        met: Arc::new(AtomicUsize::new(0)),
    };
    let store = SharedStore::with_clock(clock.clone());
    store.set(b"k".to_vec(), b"v".to_vec());
    let readers: Vec<_> = (0..2)
        .map(|_| {
            let store = store.clone();
            thread::spawn(move || store.get(b"k"))
        })
        .collect();
    for reader in readers {
        assert_eq!(reader.join().unwrap(), Some(b"v".to_vec()));
    }
    assert_eq!(
        clock.met.load(Ordering::SeqCst),
        2,
        "two reads must run at the same time: use the read lock in `get`"
    );
}

/// A clock that panics once, when it is armed. `set_ex` asks the clock while it holds the write
/// lock, so the panic poisons the lock.
#[derive(Clone, Debug)]
struct PanicOnce {
    clock: ManualClock,
    armed: Arc<AtomicBool>,
}

impl Clock for PanicOnce {
    fn now(&self) -> Instant {
        assert!(!self.armed.swap(false, Ordering::SeqCst), "the clock broke");
        self.clock.now()
    }
}

#[test]
fn shared_store_survives_a_panicking_thread() {
    let clock = PanicOnce {
        clock: ManualClock::new(),
        armed: Arc::new(AtomicBool::new(false)),
    };
    let store = SharedStore::with_clock(clock.clone());
    store.set(b"before".to_vec(), b"v".to_vec());

    clock.armed.store(true, Ordering::SeqCst);
    let broken = store.clone();
    let result =
        thread::spawn(move || broken.set_ex(b"k".to_vec(), b"v".to_vec(), Duration::MAX)).join();
    assert!(result.is_err(), "the thread should have panicked");

    // The store is still consistent, because the clock ran before anything changed.
    assert_eq!(store.get(b"before"), Some(b"v".to_vec()));
    store.set(b"after".to_vec(), b"w".to_vec());
    assert_eq!(store.get(b"after"), Some(b"w".to_vec()));
    assert_eq!(store.len(), 2);
}
