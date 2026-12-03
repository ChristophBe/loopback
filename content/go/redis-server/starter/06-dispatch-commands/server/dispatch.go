package server

// Dispatch is a Handler that looks up args[0], ignoring case, in the command table and runs it.
// Unknown commands and wrong argument counts get a RESP error reply.
func Dispatch(args []string) []byte {
	return nil
}
