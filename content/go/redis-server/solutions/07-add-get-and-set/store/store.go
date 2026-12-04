// Package store holds the data of the server.
package store

// Store is an in-memory map of string keys to string values.
// It is not safe for use from several goroutines yet.
type Store struct {
	values map[string]string
}

// New returns an empty Store.
func New() *Store {
	return &Store{values: make(map[string]string)}
}

// Set stores value under key and replaces an earlier value.
func (s *Store) Set(key, value string) {
	s.values[key] = value
}

// Get returns the value of key and whether the key exists. An empty value exists.
func (s *Store) Get(key string) (string, bool) {
	v, ok := s.values[key]
	return v, ok
}

// Len returns the number of keys the store holds.
func (s *Store) Len() int {
	return len(s.values)
}
