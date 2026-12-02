// Package reports holds the SQL queries behind `make report`: the MVP metrics
// of mvp.md (daily lesson completions and consecutive-day returns). They read
// the existing tables and select only counts and ids, never email addresses.
package reports

import "embed"

// Queries holds one *.sql file per report.
//
//go:embed *.sql
var Queries embed.FS
