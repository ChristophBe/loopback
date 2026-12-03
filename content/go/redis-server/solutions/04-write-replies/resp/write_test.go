package resp

import (
	"bytes"
	"errors"
	"math"
	"testing"
)

func TestWriteSimpleString(t *testing.T) {
	var buf bytes.Buffer
	if err := WriteSimpleString(&buf, "OK"); err != nil {
		t.Fatalf("WriteSimpleString returned an error: %v", err)
	}
	if got, want := buf.String(), "+OK\r\n"; got != want {
		t.Fatalf("WriteSimpleString wrote %q, want %q", got, want)
	}
}

func TestWriteSimpleStringRejectsLineBreak(t *testing.T) {
	for _, text := range []string{"a\r\nb", "a\nb", "a\rb"} {
		var buf bytes.Buffer
		if err := WriteSimpleString(&buf, text); err == nil {
			t.Errorf("WriteSimpleString(%q) accepted a line break", text)
		}
		if buf.Len() != 0 {
			t.Errorf("WriteSimpleString(%q) wrote %q before failing", text, buf.String())
		}
		if err := WriteError(&buf, text); err == nil {
			t.Errorf("WriteError(%q) accepted a line break", text)
		}
	}
}

func TestWriteError(t *testing.T) {
	var buf bytes.Buffer
	if err := WriteError(&buf, "ERR unknown command"); err != nil {
		t.Fatalf("WriteError returned an error: %v", err)
	}
	if got, want := buf.String(), "-ERR unknown command\r\n"; got != want {
		t.Fatalf("WriteError wrote %q, want %q", got, want)
	}
}

func TestWriteInteger(t *testing.T) {
	for _, tc := range []struct {
		n    int64
		want string
	}{
		{0, ":0\r\n"},
		{42, ":42\r\n"},
		{-7, ":-7\r\n"},
		{math.MinInt64, ":-9223372036854775808\r\n"},
		{math.MaxInt64, ":9223372036854775807\r\n"},
	} {
		var buf bytes.Buffer
		if err := WriteInteger(&buf, tc.n); err != nil {
			t.Fatalf("WriteInteger(%d) returned an error: %v", tc.n, err)
		}
		if got := buf.String(); got != tc.want {
			t.Errorf("WriteInteger(%d) wrote %q, want %q", tc.n, got, tc.want)
		}
	}
}

func TestWriteBulkString(t *testing.T) {
	for _, tc := range []struct{ in, want string }{
		{"hello", "$5\r\nhello\r\n"},
		{"", "$0\r\n\r\n"},
		{"a\r\nb", "$4\r\na\r\nb\r\n"},
		{"héllo", "$6\r\nhéllo\r\n"},
	} {
		var buf bytes.Buffer
		if err := WriteBulkString(&buf, tc.in); err != nil {
			t.Fatalf("WriteBulkString(%q) returned an error: %v", tc.in, err)
		}
		if got := buf.String(); got != tc.want {
			t.Errorf("WriteBulkString(%q) wrote %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestWriteNull(t *testing.T) {
	var buf bytes.Buffer
	if err := WriteNull(&buf); err != nil {
		t.Fatalf("WriteNull returned an error: %v", err)
	}
	if got, want := buf.String(), "$-1\r\n"; got != want {
		t.Fatalf("WriteNull wrote %q, want %q", got, want)
	}
}

type failingWriter struct{}

var errWrite = errors.New("write failed")

func (failingWriter) Write([]byte) (int, error) { return 0, errWrite }

func TestWriteReturnsWriterError(t *testing.T) {
	w := failingWriter{}
	for name, err := range map[string]error{
		"WriteSimpleString": WriteSimpleString(w, "OK"),
		"WriteError":        WriteError(w, "ERR"),
		"WriteInteger":      WriteInteger(w, 1),
		"WriteBulkString":   WriteBulkString(w, "a"),
		"WriteNull":         WriteNull(w),
	} {
		if !errors.Is(err, errWrite) {
			t.Errorf("%s error = %v, want the error of the writer", name, err)
		}
	}
}
