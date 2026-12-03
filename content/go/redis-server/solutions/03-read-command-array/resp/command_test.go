package resp

import (
	"bufio"
	"io"
	"reflect"
	"strings"
	"testing"
)

func TestReadCommand(t *testing.T) {
	r := bufio.NewReader(strings.NewReader("*2\r\n$3\r\nGET\r\n$1\r\nk\r\n"))
	got, err := ReadCommand(r)
	if err != nil {
		t.Fatalf("ReadCommand returned an error: %v", err)
	}
	if want := []string{"GET", "k"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("ReadCommand = %q, want %q", got, want)
	}
}

func TestReadCommandTwoInARow(t *testing.T) {
	r := bufio.NewReader(strings.NewReader("*1\r\n$4\r\nPING\r\n*2\r\n$4\r\nECHO\r\n$2\r\nhi\r\n"))
	for _, want := range [][]string{{"PING"}, {"ECHO", "hi"}} {
		got, err := ReadCommand(r)
		if err != nil {
			t.Fatalf("ReadCommand returned an error: %v", err)
		}
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("ReadCommand = %q, want %q", got, want)
		}
	}
}

func TestReadCommandEOF(t *testing.T) {
	_, err := ReadCommand(bufio.NewReader(strings.NewReader("")))
	if err != io.EOF {
		t.Fatalf("ReadCommand error = %v, want io.EOF", err)
	}
}

func TestReadCommandNotAnArray(t *testing.T) {
	for _, input := range []string{"+OK\r\n", "$3\r\nGET\r\n", "*x\r\n", "*1\r\n+OK\r\n", "*2\r\n$3\r\nGET\r\n"} {
		if _, err := ReadCommand(bufio.NewReader(strings.NewReader(input))); err == nil {
			t.Errorf("ReadCommand(%q) accepted malformed input", input)
		}
	}
}

func TestReadCommandHugeLengths(t *testing.T) {
	for _, input := range []string{"*9223372036854775807\r\n", "*1\r\n$9223372036854775807\r\n", "*1\r\n$2000000000\r\nab"} {
		if _, err := ReadCommand(bufio.NewReader(strings.NewReader(input))); err == nil {
			t.Errorf("ReadCommand(%q) accepted a huge length", input)
		}
	}
}
