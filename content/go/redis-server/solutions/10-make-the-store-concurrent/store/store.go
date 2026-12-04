// Package store holds the data of the server.
package store

import (
	"sync"
	"time"
)

// Store is an in-memory map of string keys to string values. A key can have a deadline.
// It is safe for use from several goroutines.
type Store struct {
	mu        sync.RWMutex // guards values and deadlines
	values    map[string]string
	deadlines map[string]time.Time // only keys that expire
	now       func() time.Time
}

// New returns an empty Store that reads the time from time.Now.
func New() *Store {
	return NewWithClock(time.Now)
}

// Set stores value under key and replaces an earlier value and its deadline.
func (s *Store) Set(key, value string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.values[key] = value
	delete(s.deadlines, key)
}

// Get returns the value of key and whether the key exists. An empty value exists.
// A key whose deadline has passed does not exist.
func (s *Store) Get(key string) (string, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	v, ok := s.values[key]
	if !ok || s.expired(key) {
		return "", false
	}
	return v, true
}

// Len returns the number of keys the store holds, including expired keys that nobody has removed yet.
func (s *Store) Len() int {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return len(s.values)
}
