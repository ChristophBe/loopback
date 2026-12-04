use redis_server::store::Store;

#[test]
fn store_set_get() {
    let mut store = Store::new();
    store.set(b"name".to_vec(), b"ada".to_vec());
    store.set(b"empty".to_vec(), Vec::new());
    store.set(b"bin\r\n".to_vec(), vec![0, 255, b'\r', b'\n']);
    assert_eq!(store.get(b"name"), Some(b"ada".to_vec()));
    assert_eq!(store.get(b"empty"), Some(Vec::new()));
    assert_eq!(store.get(b"bin\r\n"), Some(vec![0, 255, b'\r', b'\n']));
}

#[test]
fn store_get_missing() {
    let mut store = Store::new();
    assert_eq!(store.get(b"name"), None);
    store.set(b"other".to_vec(), b"x".to_vec());
    assert_eq!(store.get(b"name"), None);
    assert_eq!(store.get(b""), None);
}

#[test]
fn store_set_overwrites() {
    let mut store = Store::new();
    store.set(b"k".to_vec(), b"one".to_vec());
    store.set(b"k".to_vec(), b"two".to_vec());
    assert_eq!(store.get(b"k"), Some(b"two".to_vec()));
    assert_eq!(store.len(), 1);
    assert!(!store.is_empty());
}
