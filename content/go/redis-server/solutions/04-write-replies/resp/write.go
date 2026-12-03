package resp

import (
	"errors"
	"io"
	"strconv"
	"strings"
)

// WriteSimpleString writes s as a RESP simple string such as "+OK\r\n".
// It returns an error when s contains '\r' or '\n', which would end the frame early.
func WriteSimpleString(w io.Writer, s string) error {
	return writeLine(w, '+', s)
}

// WriteError writes msg as a RESP error such as "-ERR unknown command\r\n".
// It returns an error when msg contains '\r' or '\n'.
func WriteError(w io.Writer, msg string) error {
	return writeLine(w, '-', msg)
}

// WriteInteger writes n as a RESP integer such as ":42\r\n".
func WriteInteger(w io.Writer, n int64) error {
	buf := strconv.AppendInt([]byte{':'}, n, 10)
	_, err := w.Write(append(buf, '\r', '\n'))
	return err
}

// WriteBulkString writes s as a RESP bulk string such as "$5\r\nhello\r\n".
// s may contain any bytes, including "\r\n".
func WriteBulkString(w io.Writer, s string) error {
	buf := strconv.AppendInt([]byte{'$'}, int64(len(s)), 10)
	buf = append(buf, '\r', '\n')
	buf = append(buf, s...)
	_, err := w.Write(append(buf, '\r', '\n'))
	return err
}

// WriteNull writes the null bulk string "$-1\r\n", the reply for a missing value.
func WriteNull(w io.Writer) error {
	_, err := io.WriteString(w, "$-1\r\n")
	return err
}

// writeLine writes prefix, text and CRLF with one call to w.Write.
func writeLine(w io.Writer, prefix byte, text string) error {
	if strings.ContainsAny(text, "\r\n") {
		return errors.New("resp: simple string and error text must not contain CR or LF")
	}
	buf := make([]byte, 0, len(text)+3)
	buf = append(buf, prefix)
	buf = append(buf, text...)
	buf = append(buf, '\r', '\n')
	_, err := w.Write(buf)
	return err
}
