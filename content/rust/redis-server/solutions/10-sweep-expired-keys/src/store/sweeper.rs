//! A thread that removes expired keys on an interval.

use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use super::shared::SharedStore;

/// The shortest wait between two sweeps, so an interval of zero does not spin.
const MIN_INTERVAL: Duration = Duration::from_millis(1);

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
        let interval = interval.max(MIN_INTERVAL);
        let (stop, stopped) = mpsc::channel::<()>();
        // `move` hands the store handle and the receiving end of the channel to the thread.
        let handle = thread::spawn(move || loop {
            // Waiting on the channel is the sleep: it ends at once when the handle is stopped.
            match stopped.recv_timeout(interval) {
                Err(RecvTimeoutError::Timeout) => {
                    store.remove_expired();
                }
                Ok(()) | Err(RecvTimeoutError::Disconnected) => return,
            }
        });
        Sweeper {
            stop: Some(stop),
            handle: Some(handle),
        }
    }

    /// Stops the thread and returns after it has finished.
    pub fn stop(mut self) {
        self.shutdown();
    }

    /// Closes the channel, which wakes the thread and tells it to return, and waits for it.
    fn shutdown(&mut self) {
        drop(self.stop.take());
        if let Some(handle) = self.handle.take() {
            // The thread only returns an error if it panicked. There is nothing left to clean up.
            let _ = handle.join();
        }
    }
}

/// A handle that goes out of scope without `stop` still ends its thread.
impl Drop for Sweeper {
    fn drop(&mut self) {
        self.shutdown();
    }
}
