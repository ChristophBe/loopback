use std::io::{self, Write};

use redis_server::resp::write::{write_reply, Reply};

fn written(reply: Reply) -> Vec<u8> {
    let mut buffer = Vec::new();
    write_reply(&mut buffer, &reply).expect("writing to a Vec cannot fail");
    buffer
}

#[test]
fn write_simple_string() {
    assert_eq!(written(Reply::Simple("OK".to_string())), b"+OK\r\n");
}

#[test]
fn write_simple_string_rejects_line_break() {
    for text in ["a\r\nb", "a\nb", "a\rb"] {
        for reply in [
            Reply::Simple(text.to_string()),
            Reply::Error(text.to_string()),
        ] {
            let mut buffer = Vec::new();
            let error = write_reply(&mut buffer, &reply).expect_err("a line break must fail");
            assert_eq!(error.kind(), io::ErrorKind::InvalidInput, "{reply:?}");
            assert!(
                buffer.is_empty(),
                "{reply:?} wrote {buffer:?} before failing"
            );
        }
    }
}

#[test]
fn write_error() {
    assert_eq!(
        written(Reply::Error("ERR unknown command".to_string())),
        b"-ERR unknown command\r\n"
    );
}

#[test]
fn write_integer() {
    assert_eq!(written(Reply::Integer(0)), b":0\r\n");
    assert_eq!(written(Reply::Integer(42)), b":42\r\n");
    assert_eq!(written(Reply::Integer(-7)), b":-7\r\n");
    assert_eq!(
        written(Reply::Integer(i64::MIN)),
        b":-9223372036854775808\r\n"
    );
    assert_eq!(
        written(Reply::Integer(i64::MAX)),
        b":9223372036854775807\r\n"
    );
}

#[test]
fn write_bulk_string() {
    assert_eq!(written(Reply::Bulk(b"hello".to_vec())), b"$5\r\nhello\r\n");
    assert_eq!(written(Reply::Bulk(Vec::new())), b"$0\r\n\r\n");
    assert_eq!(
        written(Reply::Bulk(b"a\r\nb".to_vec())),
        b"$4\r\na\r\nb\r\n"
    );
    assert_eq!(
        written(Reply::Bulk("héllo".as_bytes().to_vec())),
        "$6\r\nhéllo\r\n".as_bytes()
    );
    assert_eq!(
        written(Reply::Bulk(vec![0xff, 0x00])),
        b"$2\r\n\xff\x00\r\n"
    );
}

#[test]
fn write_null() {
    assert_eq!(written(Reply::Null), b"$-1\r\n");
}

struct BrokenPipe;

impl Write for BrokenPipe {
    fn write(&mut self, _: &[u8]) -> io::Result<usize> {
        Err(io::ErrorKind::BrokenPipe.into())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[test]
fn write_returns_writer_error() {
    let replies = [
        Reply::Simple("OK".to_string()),
        Reply::Error("ERR".to_string()),
        Reply::Integer(1),
        Reply::Bulk(b"a".to_vec()),
        Reply::Null,
    ];
    for reply in replies {
        let error = write_reply(&mut BrokenPipe, &reply).expect_err("the writer fails");
        assert_eq!(error.kind(), io::ErrorKind::BrokenPipe, "{reply:?}");
    }
}
