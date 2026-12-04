use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use redis_server::server::{ping, serve, Handler};

const PING: &[u8] = b"*1\r\n$4\r\nPING\r\n";

/// Serves `ping` on a free local port in a detached thread and returns the address.
/// The accept loop ends with the test process, and each connection thread ends on EOF.
fn start() -> String {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind a free port");
    let address = listener.local_addr().unwrap().to_string();
    let handler: Handler = Arc::new(ping);
    thread::spawn(move || {
        let _ = serve(listener, handler);
    });
    address
}

/// Connects to `address`. Reads fail after two seconds instead of hanging.
fn connect(address: &str) -> (TcpStream, BufReader<TcpStream>) {
    let stream = TcpStream::connect(address).expect("connect");
    stream
        .set_read_timeout(Some(Duration::from_secs(2)))
        .unwrap();
    let reader = BufReader::new(stream.try_clone().unwrap());
    (stream, reader)
}

/// Sends a PING and reads one line of the reply.
fn round_trip(stream: &mut TcpStream, reader: &mut BufReader<TcpStream>) -> String {
    stream.write_all(PING).expect("write");
    let mut line = String::new();
    reader.read_line(&mut line).expect("read a reply");
    line
}

#[test]
fn serve_answers_ping() {
    let (mut stream, mut reader) = connect(&start());
    for _ in 0..2 {
        assert_eq!(round_trip(&mut stream, &mut reader), "+PONG\r\n");
    }
}

#[test]
fn serve_two_clients_at_once() {
    let address = start();
    let (mut idle, mut idle_reader) = connect(&address); // stays connected and sends nothing
    let (mut busy, mut busy_reader) = connect(&address);
    assert_eq!(round_trip(&mut busy, &mut busy_reader), "+PONG\r\n");
    assert_eq!(round_trip(&mut idle, &mut idle_reader), "+PONG\r\n");
}

#[test]
fn serve_closes_on_eof() {
    let (mut stream, mut reader) = connect(&start());
    assert_eq!(round_trip(&mut stream, &mut reader), "+PONG\r\n");
    stream.shutdown(Shutdown::Write).unwrap();
    let mut rest = Vec::new();
    let read = reader.read_to_end(&mut rest);
    assert!(
        matches!(read, Ok(0)),
        "read after the client closed its side = {read:?}, want Ok(0)"
    );
}

#[test]
fn serve_rejects_malformed_input() {
    let (mut stream, mut reader) = connect(&start());
    stream.write_all(b"+OK\r\n").unwrap();
    let mut line = String::new();
    reader.read_line(&mut line).expect("read an error reply");
    assert!(line.starts_with("-ERR "), "reply = {line:?}");
    let mut rest = Vec::new();
    let read = reader.read_to_end(&mut rest);
    assert!(
        matches!(read, Ok(0)),
        "read after the error reply = {read:?}, want Ok(0)"
    );
}
