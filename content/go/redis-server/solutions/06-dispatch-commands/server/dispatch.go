package server

import (
	"bytes"
	"strings"

	"github.com/ChristophBe/loopback/content/template-go/resp"
)

// maxNameLen bounds the command names that are looked up, so a huge name is not copied to upper case.
const maxNameLen = 32

// command is an entry of the command table. args is the exact number of arguments after the name.
type command struct {
	name string
	args int
	run  Handler
}

// commands maps the upper-case command name to its entry. Adding a command is one more entry.
var commands = map[string]command{
	"PING": {name: "ping", args: 0, run: Ping},
	"ECHO": {name: "echo", args: 1, run: echo},
}

// Dispatch is a Handler that looks up args[0], ignoring case, in the command table and runs it.
// Unknown commands and wrong argument counts get a RESP error reply.
func Dispatch(args []string) []byte {
	if len(args) == 0 {
		return errorReply("ERR empty command")
	}
	name := args[0]
	if len(name) > maxNameLen {
		return errorReply("ERR unknown command")
	}
	cmd, ok := commands[strings.ToUpper(name)]
	if !ok {
		return errorReply("ERR unknown command")
	}
	if len(args)-1 != cmd.args {
		return errorReply("ERR wrong number of arguments for '" + cmd.name + "' command")
	}
	return cmd.run(args)
}

// echo replies with its argument as a bulk string.
func echo(args []string) []byte {
	var buf bytes.Buffer
	_ = resp.WriteBulkString(&buf, args[1]) // a bytes.Buffer never fails
	return buf.Bytes()
}

// errorReply returns msg as a RESP error. msg must not contain user input: it is not escaped.
func errorReply(msg string) []byte {
	var buf bytes.Buffer
	_ = resp.WriteError(&buf, msg) // a bytes.Buffer never fails
	return buf.Bytes()
}
