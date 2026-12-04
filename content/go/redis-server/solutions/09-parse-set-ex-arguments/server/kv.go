package server

import (
	"bytes"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/ChristophBe/loopback/content/template-go/resp"
	"github.com/ChristophBe/loopback/content/template-go/store"
)

// maxExpirySeconds is the largest EX value. Larger values would overflow a time.Duration.
const maxExpirySeconds = math.MaxInt64 / int64(time.Second)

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

// set handles SET key value and SET key value EX seconds and replies +OK.
func (kv *KV) set(args []string) []byte {
	switch {
	case len(args) < 3:
		return errorReply("ERR wrong number of arguments for 'set' command")
	case len(args) == 3:
		kv.store.Set(args[1], args[2])
		return okReply()
	case len(args) != 5 || !strings.EqualFold(args[3], "EX"):
		return errorReply("ERR syntax error")
	}
	seconds, err := strconv.ParseInt(args[4], 10, 64)
	if err != nil || seconds <= 0 || seconds > maxExpirySeconds {
		return errorReply("ERR invalid expire time in 'set' command")
	}
	kv.store.SetEx(args[1], args[2], time.Duration(seconds)*time.Second)
	return okReply()
}

// okReply returns +OK as a RESP simple string.
func okReply() []byte {
	var buf bytes.Buffer
	_ = resp.WriteSimpleString(&buf, "OK") // a bytes.Buffer never fails
	return buf.Bytes()
}
