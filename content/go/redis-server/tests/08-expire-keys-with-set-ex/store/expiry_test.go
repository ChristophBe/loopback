package store

import (
	"sync"
	"testing"
	"time"
)

// fakeClock is a clock the tests move by hand, so no test sleeps. It is safe for use from several goroutines.
type fakeClock struct {
	mu  sync.Mutex
	now time.Time
}

func newFakeClock() *fakeClock {
	return &fakeClock{now: time.Unix(1_700_000_000, 0)}
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

func TestSetWithExpiry(t *testing.T) {
	clock := newFakeClock()
	s := NewWithClock(clock.Now)
	s.SetEx("k", "v", 10*time.Second)
	s.Set("plain", "p")
	if got, ok := s.Get("k"); !ok || got != "v" {
		t.Fatalf("Get(k) right after SetEx = %q, %v, want v, true", got, ok)
	}
	clock.Advance(9 * time.Second)
	if _, ok := s.Get("k"); !ok {
		t.Error("Get(k) after 9s of 10s: the key expired too early")
	}
	if _, ok := s.Get("plain"); !ok {
		t.Error("a key without expiry must not be affected")
	}
}

func TestGetAfterExpiry(t *testing.T) {
	clock := newFakeClock()
	s := NewWithClock(clock.Now)
	s.SetEx("k", "v", 10*time.Second)
	if _, ok := s.Get("k"); !ok {
		t.Fatal("Get(k) right after SetEx found no key")
	}
	clock.Advance(10 * time.Second)
	if got, ok := s.Get("k"); ok {
		t.Errorf("Get(k) at the deadline = %q, true, want a missing key", got)
	}
	clock.Advance(time.Hour)
	if _, ok := s.Get("k"); ok {
		t.Error("Get(k) long after the deadline found the key")
	}
	s.SetEx("gone", "v", 0)
	if _, ok := s.Get("gone"); ok {
		t.Error("a ttl of zero must expire the key at once")
	}
	s.SetEx("neg", "v", -time.Second)
	if _, ok := s.Get("neg"); ok {
		t.Error("a negative ttl must expire the key at once")
	}
}

func TestSetWithoutExpiryClearsTTL(t *testing.T) {
	clock := newFakeClock()
	s := NewWithClock(clock.Now)
	s.SetEx("k", "old", 10*time.Second)
	s.Set("k", "new")
	clock.Advance(time.Hour)
	if got, ok := s.Get("k"); !ok || got != "new" {
		t.Errorf("Get(k) = %q, %v, want new, true: Set must remove the old deadline", got, ok)
	}
	s.SetEx("j", "a", time.Hour)
	s.SetEx("j", "b", 10*time.Second)
	clock.Advance(30 * time.Second)
	if _, ok := s.Get("j"); ok {
		t.Error("a second SetEx must replace the old deadline")
	}
}
