package store

import "time"

// NewWithClock returns an empty Store that reads the time from now. Tests pass a fake clock.
func NewWithClock(now func() time.Time) *Store {
	return New()
}

// SetEx stores value under key like Set and lets the key expire after ttl.
// A ttl of zero or less expires the key at once.
func (s *Store) SetEx(key, value string, ttl time.Duration) {
}
