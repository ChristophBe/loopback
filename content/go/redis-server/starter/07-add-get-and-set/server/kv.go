package server

import "github.com/ChristophBe/loopback/content/template-go/store"

// KV serves GET and SET from a store and hands every other command to Dispatch.
type KV struct {
	store *store.Store
}

// NewKV returns a KV that reads and writes s.
func NewKV(s *store.Store) *KV {
	return &KV{store: s}
}

// Handle is a Handler: Serve(l, kv.Handle) serves the commands of Dispatch plus GET and SET.
func (kv *KV) Handle(args []string) []byte {
	return Dispatch(args)
}
