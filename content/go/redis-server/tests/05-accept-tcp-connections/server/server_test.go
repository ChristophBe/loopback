package server

import (
	"bufio"
	"io"
	"net"
	"testing"
	"time"
)

const ping = "*1\r\n$4\r\nPING\r\n"

// start serves h on a free local port and returns its address. The server stops with the test.
func start(t *testing.T, h Handler) string {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- Serve(l, h) }()
	t.Cleanup(func() {
		l.Close()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			t.Error("Serve did not return after the listener was closed")
		}
	})
	return l.Addr().String()
}

// dial connects to addr. Reads and writes fail after two seconds instead of hanging.
func dial(t *testing.T, addr string) net.Conn {
	t.Helper()
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	if err := conn.SetDeadline(time.Now().Add(2 * time.Second)); err != nil {
		t.Fatal(err)
	}
	return conn
}

// roundTrip sends ping and reads one line of the reply.
func roundTrip(t *testing.T, conn net.Conn, r *bufio.Reader) string {
	t.Helper()
	if _, err := io.WriteString(conn, ping); err != nil {
		t.Fatalf("write: %v", err)
	}
	line, err := r.ReadString('\n')
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	return line
}

func TestServeAnswersPing(t *testing.T) {
	conn := dial(t, start(t, Ping))
	r := bufio.NewReader(conn)
	for range 2 {
		if got, want := roundTrip(t, conn, r), "+PONG\r\n"; got != want {
			t.Fatalf("reply = %q, want %q", got, want)
		}
	}
}

func TestServeTwoClientsAtOnce(t *testing.T) {
	addr := start(t, Ping)
	idle := dial(t, addr) // stays connected and sends nothing
	busy := dial(t, addr)
	if got, want := roundTrip(t, busy, bufio.NewReader(busy)), "+PONG\r\n"; got != want {
		t.Fatalf("reply = %q, want %q", got, want)
	}
	if got, want := roundTrip(t, idle, bufio.NewReader(idle)), "+PONG\r\n"; got != want {
		t.Fatalf("reply = %q, want %q", got, want)
	}
}

func TestServeClosesOnEOF(t *testing.T) {
	conn := dial(t, start(t, Ping)).(*net.TCPConn)
	if err := conn.CloseWrite(); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Read(make([]byte, 1)); err != io.EOF {
		t.Fatalf("read after the client closed its side = %v, want io.EOF", err)
	}
}

func TestServeRejectsMalformedInput(t *testing.T) {
	conn := dial(t, start(t, Ping))
	r := bufio.NewReader(conn)
	if _, err := io.WriteString(conn, "+OK\r\n"); err != nil {
		t.Fatal(err)
	}
	line, err := r.ReadString('\n')
	if err != nil || len(line) < 5 || line[:5] != "-ERR " {
		t.Fatalf("reply = %q, %v, want an error reply", line, err)
	}
	if _, err := r.ReadByte(); err != io.EOF {
		t.Fatalf("read after the error reply = %v, want io.EOF", err)
	}
}

func TestServeStopsWhenListenerCloses(t *testing.T) {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- Serve(l, Ping) }()
	l.Close()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("Serve = %v, want nil after the listener closed", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("Serve did not return after the listener was closed")
	}
}
