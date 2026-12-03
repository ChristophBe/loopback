package resp

import "errors"

// ParseBulkString parses a RESP bulk string such as "$5\r\nhello\r\n".
// It returns the payload and true. The null bulk string "$-1\r\n" returns "", false and no error.
// It returns an error for malformed input, including data shorter than the announced length.
func ParseBulkString(input string) (string, bool, error) {
	return "", false, errors.New("not implemented")
}
