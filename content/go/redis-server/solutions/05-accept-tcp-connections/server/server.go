package server

import (
	"bufio"
	"bytes"
	"errors"
	"io"
	"net"

	"github.com/ChristophBe/loopback/content/template-go/resp"
)

// Handler turns the arguments of one command into the bytes of its reply.
type Handler func(args []string) []byte

// Serve accepts connections on l and serves each one in its own goroutine:
// it reads commands, calls h and writes the reply. It returns nil when l is closed.
func Serve(l net.Listener, h Handler) error {
	for {
		conn, err := l.Accept()
		if err != nil {
			if errors.Is(err, net.ErrClosed) {
				return nil
			}
			return err
		}
		go serveConn(conn, h)
	}
}

// serveConn serves one connection until the client closes it or sends invalid data.
func serveConn(conn net.Conn, h Handler) {
	defer conn.Close()
	r := bufio.NewReader(conn)
	for {
		args, err := resp.ReadCommand(r)
		if err != nil {
			if isInvalidInput(err) {
				_ = resp.WriteError(conn, "ERR protocol error")
			}
			return
		}
		if _, err := conn.Write(h(args)); err != nil {
			return
		}
	}
}

// isInvalidInput reports whether err comes from malformed data and not from the end of the stream or the network.
func isInvalidInput(err error) bool {
	var netErr net.Error
	return !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) && !errors.As(err, &netErr)
}

// Ping answers every command with "+PONG\r\n".
func Ping(args []string) []byte {
	var buf bytes.Buffer
	_ = resp.WriteSimpleString(&buf, "PONG") // a bytes.Buffer never fails
	return buf.Bytes()
}
