package resp

import (
	"bufio"
	"errors"
)

// ReadCommand reads one command, an array of bulk strings such as
// "*2\r\n$3\r\nGET\r\n$1\r\nk\r\n", from r and returns its arguments.
// It returns io.EOF when r has no more data before a command starts.
func ReadCommand(r *bufio.Reader) ([]string, error) {
	return nil, errors.New("not implemented")
}
