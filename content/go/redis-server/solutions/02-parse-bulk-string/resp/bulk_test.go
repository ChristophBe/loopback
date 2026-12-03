package resp

import "testing"

func TestParseBulkString(t *testing.T) {
	got, ok, err := ParseBulkString("$5\r\nhello\r\n")
	if err != nil {
		t.Fatalf("ParseBulkString returned an error: %v", err)
	}
	if !ok || got != "hello" {
		t.Fatalf("ParseBulkString = %q, %v, want %q, true", got, ok, "hello")
	}
}

func TestParseBulkStringWithCRLFInside(t *testing.T) {
	got, ok, err := ParseBulkString("$4\r\na\r\nb\r\n")
	if err != nil {
		t.Fatalf("ParseBulkString returned an error: %v", err)
	}
	if !ok || got != "a\r\nb" {
		t.Fatalf("ParseBulkString = %q, %v, want %q, true", got, ok, "a\r\nb")
	}
}

func TestParseBulkStringNull(t *testing.T) {
	got, ok, err := ParseBulkString("$-1\r\n")
	if err != nil {
		t.Fatalf("ParseBulkString returned an error: %v", err)
	}
	if ok || got != "" {
		t.Fatalf("ParseBulkString = %q, %v, want \"\", false", got, ok)
	}
}

func TestParseBulkStringShortData(t *testing.T) {
	for _, input := range []string{"$5\r\nhi\r\n", "$5\r\nhello", "$5\r\nhelloXX", "$3\r\n", "$x\r\nabc\r\n"} {
		if _, _, err := ParseBulkString(input); err == nil {
			t.Errorf("ParseBulkString(%q) accepted malformed input", input)
		}
	}
}

func TestParseBulkStringHugeLength(t *testing.T) {
	if _, _, err := ParseBulkString("$9223372036854775807\r\nabc\r\n"); err == nil {
		t.Error("ParseBulkString accepted a length larger than the data")
	}
}
