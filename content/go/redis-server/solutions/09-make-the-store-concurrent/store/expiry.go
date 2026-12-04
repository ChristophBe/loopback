package store

import "time"

// NewWithClock returns an empty Store that reads the time from now. Tests pass a fake clock.
// now is called while the store holds its lock, so it must not call the store.
func NewWithClock(now func() time.Time) *Store {
	return &Store{
		values:    make(map[string]string),
		deadlines: make(map[string]time.Time),
		now:       now,
	}
}

// SetEx stores value under key like Set and lets the key expire after ttl.
// A ttl of zero or less expires the key at once.
func (s *Store) SetEx(key, value string, ttl time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.values[key] = value
	s.deadlines[key] = s.now().Add(ttl)
}

// expired reports whether key has a deadline that is not after the current time.
// The caller must hold s.mu: this method does not lock, so a locked caller does not deadlock.
func (s *Store) expired(key string) bool {
	d, ok := s.deadlines[key]
	return ok && !s.now().Before(d)
}
