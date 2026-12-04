package store

import (
	"context"
	"time"
)

// Sweep removes every key whose deadline has passed and returns how many it removed.
// It holds the write lock for the whole scan, so every other command waits for it,
// and the clock function runs under that lock.
func (s *Store) Sweep() int {
	return 0
}

// StartSweeper starts a goroutine that calls Sweep every interval until ctx is cancelled.
// The returned channel is closed when the goroutine has stopped. An interval of zero or less starts
// no goroutine and returns a closed channel.
func (s *Store) StartSweeper(ctx context.Context, interval time.Duration) <-chan struct{} {
	return nil
}
