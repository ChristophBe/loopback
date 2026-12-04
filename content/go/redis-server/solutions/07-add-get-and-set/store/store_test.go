package store

import "testing"

func TestStoreSetGet(t *testing.T) {
	s := New()
	s.Set("k", "v")
	s.Set("empty", "")
	if got, ok := s.Get("k"); !ok || got != "v" {
		t.Errorf("Get(k) = %q, %v, want v, true", got, ok)
	}
	if got, ok := s.Get("empty"); !ok || got != "" {
		t.Errorf("Get(empty) = %q, %v, want an empty value that exists", got, ok)
	}
}

func TestStoreGetMissing(t *testing.T) {
	s := New()
	if got, ok := s.Get("nope"); ok || got != "" {
		t.Errorf("Get(nope) = %q, %v, want \"\", false", got, ok)
	}
	s.Set("a", "1")
	if _, ok := s.Get("b"); ok {
		t.Error("Get(b) found a key that was never set")
	}
}

func TestStoreSetOverwrites(t *testing.T) {
	s := New()
	s.Set("k", "one")
	s.Set("k", "two")
	if got, _ := s.Get("k"); got != "two" {
		t.Errorf("Get(k) = %q, want two", got)
	}
	if got := s.Len(); got != 1 {
		t.Errorf("Len() = %d, want 1 key after setting the same key twice", got)
	}
}
