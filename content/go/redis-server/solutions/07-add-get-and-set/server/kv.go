package server

import (
	"bytes"
	"strings"

	"github.com/ChristophBe/loopback/content/template-go/resp"
	"github.com/ChristophBe/loopback/content/template-go/store"
)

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
	if len(args) == 0 || len(args[0]) > maxNameLen {
		return Dispatch(args)
	}
	switch strings.ToUpper(args[0]) {
	case "GET":
		return kv.get(args)
	case "SET":
		return kv.set(args)
	}
	return Dispatch(args)
}

// get replies with the value of the key as a bulk string, or with the null bulk string for a missing key.
func (kv *KV) get(args []string) []byte {
	if len(args) != 2 {
		return errorReply("ERR wrong number of arguments for 'get' command")
	}
	var buf bytes.Buffer
	if v, ok := kv.store.Get(args[1]); ok {
		_ = resp.WriteBulkString(&buf, v) // a bytes.Buffer never fails
	} else {
		_ = resp.WriteNull(&buf)
	}
	return buf.Bytes()
}

// set stores the value and replies +OK.
func (kv *KV) set(args []string) []byte {
	if len(args) != 3 {
		return errorReply("ERR wrong number of arguments for 'set' command")
	}
	kv.store.Set(args[1], args[2])
	return okReply()
}

// okReply returns +OK as a RESP simple string.
func okReply() []byte {
	var buf bytes.Buffer
	_ = resp.WriteSimpleString(&buf, "OK") // a bytes.Buffer never fails
	return buf.Bytes()
}
