package resp

import (
	"errors"
	"io"
)

// WriteSimpleString writes s as a RESP simple string such as "+OK\r\n".
// It returns an error when s contains '\r' or '\n', which would end the frame early.
func WriteSimpleString(w io.Writer, s string) error {
	return errors.New("not implemented")
}

// WriteError writes msg as a RESP error such as "-ERR unknown command\r\n".
// It returns an error when msg contains '\r' or '\n'.
func WriteError(w io.Writer, msg string) error {
	return errors.New("not implemented")
}

// WriteInteger writes n as a RESP integer such as ":42\r\n".
func WriteInteger(w io.Writer, n int64) error {
	return errors.New("not implemented")
}

// WriteBulkString writes s as a RESP bulk string such as "$5\r\nhello\r\n".
// s may contain any bytes, including "\r\n".
func WriteBulkString(w io.Writer, s string) error {
	return errors.New("not implemented")
}

// WriteNull writes the null bulk string "$-1\r\n", the reply for a missing value.
func WriteNull(w io.Writer) error {
	return errors.New("not implemented")
}
