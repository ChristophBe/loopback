package store

import (
	"context"
	"time"
)

// Sweep removes every key whose deadline has passed and returns how many it removed.
// It holds the write lock for the whole scan, so every other command waits for it,
// and the clock function runs under that lock.
func (s *Store) Sweep() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	removed := 0
	for key := range s.deadlines {
		if s.expired(key) {
			delete(s.values, key)
			delete(s.deadlines, key)
			removed++
		}
	}
	return removed
}

// StartSweeper starts a goroutine that calls Sweep every interval until ctx is cancelled.
// The returned channel is closed when the goroutine has stopped. An interval of zero or less starts
// no goroutine and returns a closed channel.
func (s *Store) StartSweeper(ctx context.Context, interval time.Duration) <-chan struct{} {
	done := make(chan struct{})
	if interval <= 0 {
		close(done)
		return done
	}
	go func() {
		defer close(done)
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				s.Sweep()
			}
		}
	}()
	return done
}
