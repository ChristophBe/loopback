package server

import (
	"errors"
	"net"
)

// Handler turns the arguments of one command into the bytes of its reply.
type Handler func(args []string) []byte

// Serve accepts connections on l and serves each one in its own goroutine:
// it reads commands, calls h and writes the reply. It returns nil when l is closed.
func Serve(l net.Listener, h Handler) error {
	return errors.New("not implemented")
}

// Ping answers every command with "+PONG\r\n".
func Ping(args []string) []byte {
	return nil
}
