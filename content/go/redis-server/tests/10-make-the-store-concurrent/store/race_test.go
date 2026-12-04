package store

import (
	"fmt"
	"sync"
	"testing"
	"time"
)

const (
	workers = 8
	rounds  = 500
)

// runWorkers runs f in `workers` goroutines at once and waits for all of them.
func runWorkers(f func(w int)) {
	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			f(w)
		}()
	}
	wg.Wait()
}

// Run with `go test -race`: the race detector reports an unguarded access even when the values come out right.
func TestStoreConcurrentSetGet(t *testing.T) {
	s := New()
	runWorkers(func(w int) {
		own := fmt.Sprintf("own-%d", w)
		for i := 0; i < rounds; i++ {
			s.Set(own, fmt.Sprint(i))
			s.Set("shared", fmt.Sprint(w))
			s.Get("shared")
			s.Get(own)
			s.Len()
		}
	})
	for w := 0; w < workers; w++ {
		if got, ok := s.Get(fmt.Sprintf("own-%d", w)); !ok || got != fmt.Sprint(rounds-1) {
			t.Errorf("own-%d = %q, %v, want %d, true", w, got, ok, rounds-1)
		}
	}
	if _, ok := s.Get("shared"); !ok {
		t.Error("the shared key is missing")
	}
	if got, want := s.Len(), workers+1; got != want {
		t.Errorf("Len() = %d, want %d", got, want)
	}
}

func TestStoreConcurrentExpiry(t *testing.T) {
	clock := newFakeClock()
	s := NewWithClock(clock.Now)
	runWorkers(func(w int) {
		key := fmt.Sprintf("k-%d", w)
		for i := 0; i < rounds; i++ {
			s.SetEx(key, "v", time.Second)
			s.Get(key)
			s.Get("k-0")
			if w == 0 {
				clock.Advance(time.Millisecond)
			}
		}
	})
	clock.Advance(time.Hour)
	for w := 0; w < workers; w++ {
		if _, ok := s.Get(fmt.Sprintf("k-%d", w)); ok {
			t.Errorf("k-%d is still readable an hour after its deadline", w)
		}
	}
}
