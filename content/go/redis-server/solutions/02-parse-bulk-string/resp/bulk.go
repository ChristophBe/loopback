package resp

import (
	"errors"
	"strconv"
	"strings"
)

// ParseBulkString parses a RESP bulk string such as "$5\r\nhello\r\n".
// It returns the payload and true. The null bulk string "$-1\r\n" returns "", false and no error.
func ParseBulkString(input string) (string, bool, error) {
	if !strings.HasPrefix(input, "$") {
		return "", false, errors.New("resp: bulk string must start with '$'")
	}
	header, rest, ok := strings.Cut(input[1:], "\r\n")
	if !ok {
		return "", false, errors.New("resp: bulk string header must end with CRLF")
	}
	n, err := strconv.Atoi(header)
	if err != nil {
		return "", false, errors.New("resp: bulk string length is not a number")
	}
	if n == -1 {
		return "", false, nil
	}
	if n < 0 {
		return "", false, errors.New("resp: bulk string length is negative")
	}
	if n > len(rest)-2 {
		return "", false, errors.New("resp: bulk string data is shorter than its length")
	}
	if rest[n:n+2] != "\r\n" {
		return "", false, errors.New("resp: bulk string data must end with CRLF")
	}
	return rest[:n], true, nil
}
