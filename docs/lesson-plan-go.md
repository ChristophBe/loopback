# Go lesson plan: Redis-style server

The ten MVP lessons of the Redis-style server for Go (see [mvp.md](../mvp.md), In scope). Each lesson is one small change of about 5 minutes and follows [content-format.md](content-format.md). This page is the plan the lessons are written from. It does not contain the lessons.

## Rules for every lesson

- **Order:** lesson `n` is `content/go/redis-server/NN-slug.md` with `order: n`. Difficulty rises: lessons 1 to 4 are pure functions on strings and bytes, lessons 5 and 6 add the network, lessons 7 and 8 add state and time, lessons 9 and 10 add concurrency.
- **Builds on the previous lesson:** the starter code of lesson `n` is the reference solution of lesson `n-1`, plus a stub for the files that lesson `n` owns. The replay applies the lessons in order and runs each lesson's tests against its own reference solution (see `make replay`).
- **New files first:** a lesson creates new files where it can, so it does not overwrite earlier work. When it has to change a file an earlier lesson owns, it lists that file in `ownedFiles` and its starter contains the earlier reference solution of that file, so the learner keeps the earlier work.
- **Tests:** the tests of lesson `n` also run the tests of the earlier lessons, so a change that breaks them is caught. Each lesson has a test per likely failure, and `failureExplanations` names it.
- **Layout:** the packages are `resp` (protocol), `server` (network and commands) and `store` (data), all in the module of [`content/template-go`](../content/template-go). All `ownedFiles` are relative to the project root.
- **Trade-off:** each lesson body has one short section that explains the design trade-off named in the table below.

## Overview

| # | Lesson | Package | XP | Minutes |
| --- | --- | --- | --- | --- |
| 1 | Parse a simple string | `resp` | 50 | 5 |
| 2 | Parse a bulk string | `resp` | 50 | 5 |
| 3 | Read a command array | `resp` | 60 | 5 |
| 4 | Write replies | `resp` | 60 | 5 |
| 5 | Accept TCP connections | `server` | 70 | 5 |
| 6 | Dispatch commands | `server` | 70 | 5 |
| 7 | Add GET and SET | `store`, `server` | 80 | 5 |
| 8 | Expire keys with SET EX | `store`, `server` | 90 | 5 |
| 9 | Make the store safe for concurrent use | `store` | 100 | 5 |
| 10 | Sweep expired keys and stop cleanly | `store` | 110 | 5 |

## Coverage

| Topic | Lessons |
| --- | --- |
| RESP parsing | 1, 2, 3 |
| RESP writing | 4 |
| TCP server | 5, 6 |
| `GET` and `SET` | 7 |
| Expiry | 8, 10 |
| Concurrency basics | 5, 9, 10 |

## Lessons

### 1. Parse a simple string

- **Objective:** parse a RESP simple string such as `+OK\r\n` and reject input without the `+` prefix.
- **Owned files:** `resp/parse.go` (stub), `resp/parse_test.go`.
- **Tests:** `TestParseSimpleString`, `TestParseSimpleStringMissingPrefix`.
- **Trade-off:** RESP frames its data with a type byte and `\r\n` instead of a fixed header, so a human can read it and `telnet` can talk to the server, at the price of scanning for the terminator.
- **Builds on:** the template repo (`resp/doc.go`). This lesson exists as `content/go/redis-server/01-parse-simple-string.md`.

### 2. Parse a bulk string

- **Objective:** parse a length-prefixed bulk string such as `$5\r\nhello\r\n`, including the null bulk string `$-1\r\n`.
- **Owned files:** `resp/bulk.go` (stub), `resp/bulk_test.go`.
- **Tests:** `TestParseBulkString`, `TestParseBulkStringWithCRLFInside`, `TestParseBulkStringNull`, `TestParseBulkStringShortData`.
- **Trade-off:** a length prefix makes the value binary-safe, because the payload may contain `\r\n`, but the parser has to trust the length and check it against the data it has.
- **Builds on:** 1 (the `resp` package and the CRLF handling of `Parse`).

### 3. Read a command array

- **Objective:** read one command, an array of bulk strings such as `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n`, from a `bufio.Reader` and return its arguments.
- **Owned files:** `resp/command.go` (stub), `resp/command_test.go`.
- **Tests:** `TestReadCommand`, `TestReadCommandTwoInARow`, `TestReadCommandEOF`, `TestReadCommandNotAnArray`.
- **Trade-off:** reading from a stream instead of a string handles several commands per connection and partial reads, at the price of the parser owning a `bufio.Reader` and the buffering that comes with it.
- **Builds on:** 2 (the bulk string parser).

### 4. Write replies

- **Objective:** write the four reply types the server needs: simple string, error, integer and bulk string (with the null bulk string for a missing value).
- **Owned files:** `resp/write.go` (stub), `resp/write_test.go`.
- **Tests:** `TestWriteSimpleString`, `TestWriteError`, `TestWriteInteger`, `TestWriteBulkString`, `TestWriteNull`.
- **Trade-off:** writing to an `io.Writer` instead of returning a string lets the server write straight to a connection and the tests write to a `bytes.Buffer`, at the price of handling write errors.
- **Builds on:** 3 (the `resp` package). Closes the protocol part: read in 1 to 3, write in 4.

### 5. Accept TCP connections

- **Objective:** listen on a TCP address, accept connections and answer `PING` with `+PONG\r\n` on each.
- **Owned files:** `server/server.go` (stub), `server/server_test.go`.
- **Tests:** `TestServeAnswersPing`, `TestServeTwoClientsAtOnce`, `TestServeClosesOnEOF`.
- **Trade-off:** one goroutine per connection keeps the handler straight-line code and is cheap in Go, at the price of no limit on connections until a later lesson adds one.
- **Builds on:** 3 and 4 (read a command, write a reply). The server takes a `Handler func(args []string) []byte` so lesson 6 can plug in a dispatcher.

### 6. Dispatch commands

- **Objective:** look up a command by name, case-insensitively, in a command table, and answer unknown commands and wrong argument counts with a RESP error. Add `ECHO`.
- **Owned files:** `server/dispatch.go` (stub), `server/dispatch_test.go`.
- **Tests:** `TestDispatchPing`, `TestDispatchEcho`, `TestDispatchLowercase`, `TestDispatchUnknownCommand`, `TestDispatchWrongArgCount`.
- **Trade-off:** a map from name to function adds a command without touching the others, where a `switch` is easier to read at first but grows into one long function.
- **Builds on:** 5 (the `Handler` type) and 4 (error replies).

### 7. Add GET and SET

- **Objective:** keep string values in an in-memory store and serve `SET key value` and `GET key`, with the null bulk string for a missing key.
- **Owned files:** `store/store.go` (stub), `store/store_test.go`, `server/kv.go` (stub), `server/kv_test.go`.
- **Tests:** `TestStoreSetGet`, `TestStoreGetMissing`, `TestStoreSetOverwrites`, `TestGetCommand`, `TestSetCommand`, `TestKVDelegatesToDispatch`.
- **Trade-off:** a plain `map[string]string` is the simplest store and fast, but it is not safe for use from several goroutines, which the server already does. Lesson 9 fixes that.
- **Builds on:** 6. `server/kv.go` defines `KV`, whose `Handle` serves `GET` and `SET` and hands every other command to `Dispatch`, because the argument count of the command table is exact and `SET` takes an optional `EX` in lesson 8. Lesson 7 exists as `content/go/redis-server/07-add-get-and-set.md`.

### 8. Expire keys with SET EX

- **Objective:** support `SET key value EX seconds` and make `GET` return the null bulk string once the key has expired.
- **Owned files:** `store/expiry.go` (stub), `store/expiry_test.go`, `store/store.go` (starts from the lesson 7 solution, gets the deadline fields), `server/kv.go` (starts from the lesson 7 solution), `server/kv_test.go`.
- **Tests:** `TestSetWithExpiry`, `TestGetAfterExpiry`, `TestSetWithoutExpiryClearsTTL`, `TestSetExInvalidSeconds`.
- **Trade-off:** checking the deadline when a key is read (lazy expiry) costs nothing for keys nobody reads, but expired keys that are never read stay in memory. Lesson 10 adds the sweep. The store takes a clock function so the tests do not sleep.
- **Builds on:** 7 (the store and the `SET` and `GET` commands).

### 9. Make the store safe for concurrent use

- **Objective:** protect the store with a `sync.RWMutex` so that parallel `GET` and `SET` calls pass `go test -race`.
- **Owned files:** `store/store.go` and `store/expiry.go` (start from the lesson 8 solution), `store/race_test.go`.
- **Tests:** `TestStoreConcurrentSetGet` (run with `-race`), `TestStoreConcurrentExpiry`.
- **Trade-off:** one `RWMutex` around the whole map is easy to prove correct and lets reads run in parallel, but writers block everyone. Sharding the map reduces that and is not worth the complexity at this size.
- **Builds on:** 8 (the store with expiry). The check runner runs this lesson's tests with `-race`.

### 10. Sweep expired keys and stop cleanly

- **Objective:** start a goroutine that removes expired keys on an interval and stops when its `context.Context` is cancelled.
- **Owned files:** `store/sweeper.go` (stub), `store/sweeper_test.go`.
- **Tests:** `TestSweepRemovesExpiredKeys`, `TestSweepKeepsLiveKeys`, `TestSweepStopsOnCancel`, `TestSweeperWithoutInterval`.
- **Trade-off:** a periodic sweep bounds memory held by dead keys, but it holds the lock while it scans and adds latency for commands. Scanning in small batches trades sweep speed for shorter pauses.
- **Builds on:** 9 (the locked store) and 8 (the clock and deadlines). Closes the course: a server that parses, serves, stores and expires.

## Checks before the lessons are written

- `make lint-docs` passes for this page.
- Each lesson issue links its row here and, per [definition-of-ready.md](definition-of-ready.md), requires `make lint-content` and the replay with the reference solutions of all earlier lessons.
