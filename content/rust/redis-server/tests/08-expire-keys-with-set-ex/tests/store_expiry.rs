use std::time::Duration;

use redis_server::store::expiry::ManualClock;
use redis_server::store::Store;

fn secs(n: u64) -> Duration {
    Duration::from_secs(n)
}

fn store_with_clock() -> (Store, ManualClock) {
    let clock = ManualClock::new();
    (Store::with_clock(clock.clone()), clock)
}

#[test]
fn set_with_expiry() {
    let (mut store, clock) = store_with_clock();
    store.set_ex(b"k".to_vec(), b"v".to_vec(), secs(10));
    store.set(b"plain".to_vec(), b"p".to_vec());
    assert_eq!(store.get(b"k"), Some(b"v".to_vec()));
    clock.advance(Duration::from_millis(9_999));
    assert_eq!(store.get(b"k"), Some(b"v".to_vec()));
    clock.advance(secs(3600));
    assert_eq!(
        store.get(b"plain"),
        Some(b"p".to_vec()),
        "a key without a deadline never expires"
    );
}

#[test]
fn get_after_expiry() {
    let (mut store, clock) = store_with_clock();
    store.set_ex(b"k".to_vec(), b"v".to_vec(), secs(10));
    assert_eq!(store.get(b"k"), Some(b"v".to_vec()));
    clock.advance(secs(10));
    assert_eq!(store.get(b"k"), None, "the key is gone at its deadline");
    assert_eq!(store.len(), 1, "nothing removes the key before lesson 10");

    store.set_ex(b"zero".to_vec(), b"v".to_vec(), Duration::ZERO);
    assert_eq!(store.get(b"zero"), None, "a ttl of zero expires at once");
}

#[test]
fn set_without_expiry_clears_ttl() {
    let (mut store, clock) = store_with_clock();
    store.set_ex(b"k".to_vec(), b"one".to_vec(), secs(10));
    clock.advance(secs(5));
    assert_eq!(store.get(b"k"), Some(b"one".to_vec()));
    store.set(b"k".to_vec(), b"two".to_vec());
    clock.advance(secs(60));
    assert_eq!(store.get(b"k"), Some(b"two".to_vec()));

    // A second set_ex replaces the deadline too.
    store.set_ex(b"j".to_vec(), b"v".to_vec(), secs(10));
    clock.advance(secs(5));
    store.set_ex(b"j".to_vec(), b"v".to_vec(), secs(10));
    clock.advance(secs(6));
    assert_eq!(store.get(b"j"), Some(b"v".to_vec()));
    clock.advance(secs(4));
    assert_eq!(store.get(b"j"), None);
}

#[test]
fn set_ex_with_a_huge_ttl_does_not_panic() {
    let (mut store, clock) = store_with_clock();
    store.set_ex(b"k".to_vec(), b"v".to_vec(), Duration::MAX);
    clock.advance(secs(3600));
    assert_eq!(store.get(b"k"), Some(b"v".to_vec()));
}
