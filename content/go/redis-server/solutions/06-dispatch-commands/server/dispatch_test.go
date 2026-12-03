package server

import (
	"strings"
	"testing"
)

func TestDispatchPing(t *testing.T) {
	if got, want := string(Dispatch([]string{"PING"})), "+PONG\r\n"; got != want {
		t.Fatalf("Dispatch(PING) = %q, want %q", got, want)
	}
}

func TestDispatchEcho(t *testing.T) {
	for _, tc := range []struct{ arg, want string }{
		{"hey", "$3\r\nhey\r\n"},
		{"", "$0\r\n\r\n"},
		{"a\r\nb", "$4\r\na\r\nb\r\n"},
	} {
		if got := string(Dispatch([]string{"ECHO", tc.arg})); got != tc.want {
			t.Errorf("Dispatch(ECHO %q) = %q, want %q", tc.arg, got, tc.want)
		}
	}
}

func TestDispatchLowercase(t *testing.T) {
	if got, want := string(Dispatch([]string{"ping"})), "+PONG\r\n"; got != want {
		t.Errorf("Dispatch(ping) = %q, want %q", got, want)
	}
	if got, want := string(Dispatch([]string{"eChO", "hey"})), "$3\r\nhey\r\n"; got != want {
		t.Errorf("Dispatch(eChO hey) = %q, want %q", got, want)
	}
}

// isOneLineError reports whether reply is exactly one RESP error line.
func isOneLineError(reply string) bool {
	return strings.HasPrefix(reply, "-ERR ") && strings.HasSuffix(reply, "\r\n") && strings.Count(reply, "\n") == 1
}

func TestDispatchUnknownCommand(t *testing.T) {
	for _, args := range [][]string{
		{"NOPE"},
		{"NOPE", "a"},
		{"no\r\npe"},
		{strings.Repeat("x", 1<<20)},
		{},
	} {
		got := string(Dispatch(args))
		if !isOneLineError(got) {
			t.Errorf("Dispatch(%.20q) = %.40q, want one error line that starts with -ERR", args, got)
		}
		if len(got) > 100 {
			t.Errorf("Dispatch(%.20q) replied with %d bytes, want a short error", args, len(got))
		}
	}
}

func TestDispatchWrongArgCount(t *testing.T) {
	for _, args := range [][]string{{"ECHO"}, {"ECHO", "a", "b"}, {"PING", "x"}} {
		got := string(Dispatch(args))
		if !isOneLineError(got) || !strings.Contains(got, "wrong number of arguments") {
			t.Errorf("Dispatch(%q) = %q, want an error about the number of arguments", args, got)
		}
	}
}
