package server

import (
	"strings"
	"testing"
	"time"

	"github.com/ChristophBe/loopback/content/template-go/store"
)

// clock is a time source the tests move by hand.
type clock struct{ now time.Time }

func (c *clock) Now() time.Time          { return c.now }
func (c *clock) Advance(d time.Duration) { c.now = c.now.Add(d) }

func newClock() *clock { return &clock{now: time.Unix(1_700_000_000, 0)} }

func TestGetCommand(t *testing.T) {
	s := store.New()
	s.Set("k", "v")
	s.Set("empty", "")
	s.Set("crlf", "a\r\nb")
	kv := NewKV(s)
	for _, tc := range []struct {
		args []string
		want string
	}{
		{[]string{"GET", "k"}, "$1\r\nv\r\n"},
		{[]string{"get", "k"}, "$1\r\nv\r\n"},
		{[]string{"GET", "empty"}, "$0\r\n\r\n"},
		{[]string{"GET", "crlf"}, "$4\r\na\r\nb\r\n"},
		{[]string{"GET", "missing"}, "$-1\r\n"},
	} {
		if got := string(kv.Handle(tc.args)); got != tc.want {
			t.Errorf("Handle(%q) = %q, want %q", tc.args, got, tc.want)
		}
	}
	for _, args := range [][]string{{"GET"}, {"GET", "a", "b"}} {
		got := string(kv.Handle(args))
		if !isOneLineError(got) || !strings.Contains(got, "wrong number of arguments") {
			t.Errorf("Handle(%q) = %q, want an error about the number of arguments", args, got)
		}
	}
}

func TestSetCommand(t *testing.T) {
	s := store.New()
	kv := NewKV(s)
	if got, want := string(kv.Handle([]string{"SET", "k", "v"})), "+OK\r\n"; got != want {
		t.Fatalf("Handle(SET k v) = %q, want %q", got, want)
	}
	if got, ok := s.Get("k"); !ok || got != "v" {
		t.Errorf("after SET k v, Get(k) = %q, %v, want v, true", got, ok)
	}
	if got := string(kv.Handle([]string{"set", "k", "w"})); got != "+OK\r\n" {
		t.Errorf("Handle(set k w) = %q, want +OK", got)
	}
	if got, _ := s.Get("k"); got != "w" {
		t.Errorf("after SET k w, Get(k) = %q, want w", got)
	}
	if got := string(kv.Handle([]string{"SET", "e", ""})); got != "+OK\r\n" {
		t.Errorf("Handle(SET e \"\") = %q, want +OK", got)
	}
	if _, ok := s.Get("e"); !ok {
		t.Error("an empty value must be stored")
	}
	for _, args := range [][]string{{"SET"}, {"SET", "k"}} {
		got := string(kv.Handle(args))
		if !isOneLineError(got) || !strings.Contains(got, "wrong number of arguments") {
			t.Errorf("Handle(%q) = %q, want an error about the number of arguments", args, got)
		}
	}
}

func TestKVDelegatesToDispatch(t *testing.T) {
	kv := NewKV(store.New())
	if got, want := string(kv.Handle([]string{"PING"})), "+PONG\r\n"; got != want {
		t.Errorf("Handle(PING) = %q, want %q", got, want)
	}
	if got := string(kv.Handle([]string{"NOPE\r\n"})); !isOneLineError(got) {
		t.Errorf("Handle(unknown) = %q, want one error line", got)
	}
	if got := string(kv.Handle(nil)); !isOneLineError(got) {
		t.Errorf("Handle(nil) = %q, want one error line", got)
	}
	if got := string(kv.Handle([]string{strings.Repeat("g", 1<<20)})); !isOneLineError(got) || len(got) > 100 {
		t.Errorf("Handle(huge name) replied with %d bytes, want a short error line", len(got))
	}
}

func TestGetAfterExpiry(t *testing.T) {
	c := newClock()
	kv := NewKV(store.NewWithClock(c.Now))
	if got := string(kv.Handle([]string{"SET", "k", "v", "EX", "10"})); got != "+OK\r\n" {
		t.Fatalf("Handle(SET k v EX 10) = %q, want +OK", got)
	}
	c.Advance(9 * time.Second)
	if got, want := string(kv.Handle([]string{"GET", "k"})), "$1\r\nv\r\n"; got != want {
		t.Errorf("GET after 9s = %q, want %q", got, want)
	}
	c.Advance(time.Second)
	if got, want := string(kv.Handle([]string{"GET", "k"})), "$-1\r\n"; got != want {
		t.Errorf("GET after 10s = %q, want the null bulk string %q", got, want)
	}
	if got := string(kv.Handle([]string{"set", "j", "v", "ex", "5"})); got != "+OK\r\n" {
		t.Errorf("Handle(set j v ex 5) = %q, want +OK: EX is case-insensitive", got)
	}
}

func TestSetWithoutExpiryClearsTTL(t *testing.T) {
	c := newClock()
	kv := NewKV(store.NewWithClock(c.Now))
	kv.Handle([]string{"SET", "k", "old", "EX", "10"})
	kv.Handle([]string{"SET", "k", "new"})
	c.Advance(time.Hour)
	if got, want := string(kv.Handle([]string{"GET", "k"})), "$3\r\nnew\r\n"; got != want {
		t.Errorf("GET = %q, want %q: a plain SET must remove the old deadline", got, want)
	}
}

func TestSetExInvalidSeconds(t *testing.T) {
	c := newClock()
	s := store.NewWithClock(c.Now)
	kv := NewKV(s)
	kv.Handle([]string{"SET", "k", "keep"})
	for _, seconds := range []string{"0", "-1", "abc", "", "1.5", " 5", "99999999999999999999", "9223372036854775807", "no\r\nope"} {
		got := string(kv.Handle([]string{"SET", "k", "v", "EX", seconds}))
		if !isOneLineError(got) || len(got) > 100 {
			t.Errorf("Handle(SET k v EX %.20q) = %.60q, want a short one-line error", seconds, got)
		}
		if v, _ := s.Get("k"); v != "keep" {
			t.Errorf("after a rejected SET with EX %.20q the value is %q, want it unchanged", seconds, v)
		}
	}
	for _, args := range [][]string{
		{"SET", "k", "v", "EX"},
		{"SET", "k", "v", "PX", "10"},
		{"SET", "k", "v", "EX", "10", "NX"},
		{"SET", "k", "v", "x"},
	} {
		got := string(kv.Handle(args))
		if !isOneLineError(got) || !strings.Contains(got, "syntax error") {
			t.Errorf("Handle(%q) = %q, want a syntax error", args, got)
		}
	}
}
