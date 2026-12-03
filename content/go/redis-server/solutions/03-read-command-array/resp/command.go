package resp

import (
	"bufio"
	"errors"
	"io"
	"strconv"
	"strings"
)

// Limits protect the server from a client that announces huge sizes.
const (
	maxArgs    = 1 << 20
	maxBulkLen = 512 << 20
)

// ReadCommand reads one command, an array of bulk strings such as
// "*2\r\n$3\r\nGET\r\n$1\r\nk\r\n", from r and returns its arguments.
// It returns io.EOF when r has no more data before a command starts.
func ReadCommand(r *bufio.Reader) ([]string, error) {
	header, err := r.ReadString('\n')
	if err != nil {
		if err == io.EOF && header != "" {
			err = io.ErrUnexpectedEOF
		}
		return nil, err
	}
	if len(header) < 3 || header[0] != '*' || header[len(header)-2:] != "\r\n" {
		return nil, errors.New("resp: command must be an array")
	}
	count, err := strconv.Atoi(header[1 : len(header)-2])
	if err != nil || count < 0 || count > maxArgs {
		return nil, errors.New("resp: invalid array length")
	}
	var args []string
	for range count {
		arg, err := readBulk(r)
		if err != nil {
			return nil, err
		}
		args = append(args, arg)
	}
	return args, nil
}

// readBulk reads the bytes of one bulk string from r and parses them.
func readBulk(r *bufio.Reader) (string, error) {
	line, err := r.ReadString('\n')
	if err != nil {
		return "", unexpected(err)
	}
	if len(line) < 3 || line[0] != '$' || !strings.HasSuffix(line, "\r\n") {
		return "", errors.New("resp: array element must be a bulk string")
	}
	n, err := strconv.Atoi(line[1 : len(line)-2])
	if err != nil || n < 0 || n > maxBulkLen {
		return "", errors.New("resp: invalid bulk string length")
	}
	// Read through a LimitReader so memory grows with the data that arrives, not with the announced length.
	payload, err := io.ReadAll(io.LimitReader(r, int64(n)+2))
	if err != nil {
		return "", err
	}
	if len(payload) < n+2 {
		return "", io.ErrUnexpectedEOF
	}
	value, _, err := ParseBulkString(line + string(payload))
	return value, err
}

// unexpected turns an end of input inside a command into io.ErrUnexpectedEOF.
func unexpected(err error) error {
	if err == io.EOF {
		return io.ErrUnexpectedEOF
	}
	return err
}
