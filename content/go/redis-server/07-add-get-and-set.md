---
id: go-redis-07-add-get-and-set
type: lesson
language: go
project: redis-server
order: 7
title: Add GET and SET
minutes: 5
xp: 80
ownedFiles:
  - store/store.go
  - store/store_test.go
  - server/kv.go
  - server/kv_test.go
referenceSolution: solutions/07-add-get-and-set
starterFiles: starter/07-add-get-and-set
testFiles: tests/07-add-get-and-set
hints:
  - 'Give `Store` a `map[string]string` field and create it in `New`. A nil map panics on the first write.'
  - 'Read with the two-value form `v, ok := s.values[key]`, so an empty value is not mistaken for a missing key.'
  - 'In `Handle`, compare `strings.ToUpper(args[0])` with `"GET"` and `"SET"` and hand everything else to `Dispatch(args)`. Check `len(args)` before you read `args[1]` and `args[2]`.'
  - 'Reply with `resp.WriteBulkString` for a value, `resp.WriteNull` for a missing key and `resp.WriteSimpleString(&buf, "OK")` for `SET`. `errorReply` from lesson 6 builds the error replies.'
failureExplanations:
  TestStoreSetGet: '`Get` must return what `Set` stored. An empty value is a value: return it with `true`.'
  TestStoreGetMissing: 'A key that was never set returns `"", false`. Use the second result of the map lookup instead of testing for an empty string.'
  TestStoreSetOverwrites: 'A second `Set` on the same key replaces the value and does not add a key. Assign to the map entry.'
  TestGetCommand: '`GET key` replies with the value as a bulk string and with the null bulk string `$-1\r\n` for a missing key. The command name is case-insensitive, and `GET` takes exactly one argument. Do not put the key into an error reply.'
  TestSetCommand: '`SET key value` stores the value and replies `+OK\r\n`. It takes exactly two arguments. Any other count gets an error that contains `wrong number of arguments`, and the store stays unchanged.'
  TestKVDelegatesToDispatch: 'Commands other than `GET` and `SET`, an empty command and a huge name still go to `Dispatch`, so `PING` and `ECHO` keep working. Check the name length before `strings.ToUpper`, as `Dispatch` does.'
---

## Objective

Keep string values in a store and serve `SET` and `GET`.

## Instructions

Implement `Store` in `store/store.go` and `KV` in `server/kv.go`.

- `store.New()` returns an empty store. `Set(key, value)` stores a value and replaces an earlier one. `Get(key)` returns the value and whether the key exists. `Len()` returns the number of keys.
- `NewKV(s)` returns a `KV` on top of the store `s`. `kv.Handle` is a `Handler`, so `Serve(l, kv.Handle)` serves it.
- `GET key` replies with the value as a bulk string, or with the null bulk string `$-1\r\n` when the key does not exist. An empty value is a bulk string of length 0.
- `SET key value` stores the value and replies `+OK\r\n`.
- Command names are case-insensitive. `GET` takes one argument and `SET` two. Any other count gets an error that starts with `-ERR wrong number of arguments`.
- Every other command, including an empty one, goes to `Dispatch`, so `PING` and `ECHO` keep working.
- Never put what the client sent into an error reply. It may contain `\r\n` or be very long.

The store is not safe for use from several goroutines yet. Lesson 10 fixes that.

## Trade-off: a plain map

A `map[string]string` is the simplest store and fast. The price is that a map must not be used from several goroutines at once, and the server already runs one goroutine per connection. Until lesson 10 adds a lock, two clients that send commands at the same moment can corrupt the map.
