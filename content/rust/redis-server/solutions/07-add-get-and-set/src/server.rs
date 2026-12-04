//! The TCP server: accepts connections and answers commands.

use std::io::{self, BufReader};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;
use std::thread;

use crate::resp::command::read_command;
use crate::resp::write::{write_reply, Reply};
use crate::resp::ParseError;

pub mod dispatch;
pub mod kv;

/// Turns the arguments of one command into its reply.
///
/// It is a trait object behind an `Arc`, so every connection thread can hold the same handler.
/// `Send + Sync` tells the compiler that this is safe across threads.
pub type Handler = Arc<dyn Fn(&[Vec<u8>]) -> Reply + Send + Sync>;

/// Accepts connections on `listener` and serves each one on its own thread.
///
/// It runs until accepting fails, which ends it with that error.
pub fn serve(listener: TcpListener, handler: Handler) -> io::Result<()> {
    for stream in listener.incoming() {
        let stream = stream?;
        let handler = Arc::clone(&handler);
        // `move` hands the stream and the handler to the new thread.
        thread::spawn(move || serve_connection(stream, handler));
    }
    Ok(())
}

/// Serves one connection until the client closes it or sends invalid data.
fn serve_connection(mut stream: TcpStream, handler: Handler) {
    let Ok(read_half) = stream.try_clone() else {
        return;
    };
    let mut reader = BufReader::new(read_half);
    loop {
        match read_command(&mut reader) {
            Ok(Some(args)) => {
                if write_reply(&mut stream, &handler(&args)).is_err() {
                    return;
                }
            }
            // The client closed the connection, the network failed or the command was cut off:
            // nobody is left to read a reply.
            Ok(None) | Err(ParseError::Io(_) | ParseError::Incomplete) => return,
            // Anything else is invalid input, and the rest of the stream cannot be trusted.
            Err(_) => {
                let _ = write_reply(&mut stream, &Reply::Error("ERR protocol error".to_string()));
                return;
            }
        }
    }
}

/// Answers every command with `+PONG\r\n`.
pub fn ping(_args: &[Vec<u8>]) -> Reply {
    Reply::Simple("PONG".to_string())
}
