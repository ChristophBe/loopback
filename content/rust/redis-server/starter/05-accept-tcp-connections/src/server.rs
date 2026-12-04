//! The TCP server: accepts connections and answers commands.

use std::io;
use std::net::TcpListener;
use std::sync::Arc;

use crate::resp::write::Reply;

/// Turns the arguments of one command into its reply.
///
/// It is a trait object behind an `Arc`, so every connection thread can hold the same handler.
/// `Send + Sync` tells the compiler that this is safe across threads.
pub type Handler = Arc<dyn Fn(&[Vec<u8>]) -> Reply + Send + Sync>;

/// Accepts connections on `listener` and serves each one on its own thread.
///
/// It runs until accepting fails, which ends it with that error.
pub fn serve(listener: TcpListener, handler: Handler) -> io::Result<()> {
    // TODO: for each incoming connection, clone the `Arc` and start a thread with a `move`
    // closure. The thread reads commands with `read_command`, calls the handler and writes
    // the reply with `write_reply`. At the end of the stream it returns, so the stream closes.
    // On invalid input it writes `Reply::Error("ERR protocol error")` first.
    let _ = (listener, handler);
    Err(io::Error::other("not implemented"))
}

/// Answers every command with `+PONG\r\n`.
pub fn ping(_args: &[Vec<u8>]) -> Reply {
    // TODO: return the simple string `PONG`.
    Reply::Null
}
