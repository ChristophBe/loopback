package store

import (
	"context"
	"testing"
	"time"
)

// patience is how long a test waits for the sweeper goroutine. It is far above what a pass needs,
// so a slow machine does not fail the test and a pass does not wait for it.
const patience = 5 * time.Second

// waitFor polls cond until it is true or patience is over.
func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(patience)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for %s", what)
		}
		time.Sleep(time.Millisecond)
	}
}

func TestSweepRemovesExpiredKeys(t *testing.T) {
	clock := newFakeClock()
	s := NewWithClock(clock.Now)
	s.SetEx("a", "1", 10*time.Second)
	s.SetEx("b", "2", 20*time.Second)
	s.Set("plain", "3")
	clock.Advance(time.Minute)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	s.StartSweeper(ctx, time.Millisecond)

	waitFor(t, "the sweeper to remove both expired keys", func() bool { return s.Len() == 1 })
	if got, ok := s.Get("plain"); !ok || got != "3" {
		t.Errorf("Get(plain) = %q, %v, want 3, true", got, ok)
	}
}

func TestSweepKeepsLiveKeys(t *testing.T) {
	clock := newFakeClock()
	s := NewWithClock(clock.Now)
	s.SetEx("dead", "1", 10*time.Second)
	s.SetEx("live", "2", time.Hour)
	s.Set("plain", "3")
	if got := s.Sweep(); got != 0 {
		t.Fatalf("Sweep() before any deadline = %d, want 0", got)
	}
	clock.Advance(time.Minute)
	if got := s.Sweep(); got != 1 {
		t.Errorf("Sweep() = %d, want 1 removed key", got)
	}
	if got := s.Len(); got != 2 {
		t.Errorf("Len() = %d, want 2 keys left", got)
	}
	for _, key := range []string{"live", "plain"} {
		if _, ok := s.Get(key); !ok {
			t.Errorf("Sweep removed %q, which has not expired", key)
		}
	}
	if got := s.Sweep(); got != 0 {
		t.Errorf("a second Sweep() = %d, want 0", got)
	}
}

func TestSweepStopsOnCancel(t *testing.T) {
	s := New()
	ctx, cancel := context.WithCancel(context.Background())
	done := s.StartSweeper(ctx, time.Millisecond)
	cancel()
	select {
	case <-done:
	case <-time.After(patience):
		t.Fatal("the sweeper goroutine did not stop after the context was cancelled")
	}
}

func TestSweeperWithoutInterval(t *testing.T) {
	s := New()
	select {
	case <-s.StartSweeper(context.Background(), 0):
	case <-time.After(patience):
		t.Fatal("an interval of zero must not start a goroutine, and the channel must be closed")
	}
}
