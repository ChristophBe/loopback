//! A thread that removes expired keys on an interval.

use std::sync::mpsc::Sender;
use std::thread::JoinHandle;
use std::time::Duration;

use super::shared::SharedStore;

/// A running sweep thread. `stop` or dropping the handle ends the thread and waits for it.
#[derive(Debug)]
pub struct Sweeper {
    stop: Option<Sender<()>>,
    handle: Option<JoinHandle<()>>,
}

impl Sweeper {
    /// Starts a thread that calls `remove_expired` on `store` every `interval`.
    ///
    /// An interval shorter than one millisecond counts as one millisecond.
    pub fn start(store: SharedStore, interval: Duration) -> Sweeper {
        // TODO: create a channel with `mpsc::channel`. Spawn a thread with a `move` closure that
        // loops on `recv_timeout(interval)` of the receiver: on `Err(RecvTimeoutError::Timeout)`
        // call `store.remove_expired()`, on anything else return. Keep the `Sender` and the
        // `JoinHandle` in the `Sweeper`. Raise an interval below 1 ms to 1 ms.
        let _ = (store, interval);
        Sweeper {
            stop: None,
            handle: None,
        }
    }

    /// Stops the thread and returns after it has finished.
    pub fn stop(mut self) {
        self.shutdown();
    }

    /// Closes the channel, which wakes the thread and tells it to return, and waits for it.
    fn shutdown(&mut self) {
        // TODO: take the `Sender` out of `self.stop` and drop it, then take the `JoinHandle` out
        // of `self.handle` and call `join` on it.
        let _ = (&self.stop, &self.handle);
    }
}

/// A handle that goes out of scope without `stop` still ends its thread.
impl Drop for Sweeper {
    fn drop(&mut self) {
        self.shutdown();
    }
}
