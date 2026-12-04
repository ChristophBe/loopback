package server

import (
	"strings"
	"testing"

	"github.com/ChristophBe/loopback/content/template-go/store"
)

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
	for _, args := range [][]string{{"SET"}, {"SET", "k"}, {"SET", "k", "v", "x"}} {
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
