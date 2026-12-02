package reports_test

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	_ "github.com/lib/pq"

	"github.com/ChristophBe/loopback/backend/ent"
	"github.com/ChristophBe/loopback/backend/ent/enttest"
	"github.com/ChristophBe/loopback/backend/reports"
)

// day returns midnight UTC of the given day in January 2026.
func day(d int) time.Time { return time.Date(2026, time.January, d, 0, 0, 0, 0, time.UTC) }

// openSeeded creates a private Postgres schema, so parallel test packages do
// not see each other's rows, and seeds it:
//
//	completions: day 1: ann l1, bob l1; day 2: ann l2, ann l2 (second report); day 4: bob l1
//	sessions:    day 1: ann, bob; day 1 (second): ann; day 3: cy
//	streak days: ann 1,2,3 | bob 1,3,5 (gap) | cy 10,11 and 20
func openSeeded(t *testing.T) *sql.DB {
	t.Helper()
	base := os.Getenv("TEST_DATABASE_URL")
	if base == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()
	admin, err := sql.Open("postgres", base)
	if err != nil {
		t.Fatal(err)
	}
	schema := fmt.Sprintf("reports_%d", time.Now().UnixNano())
	if _, err := admin.ExecContext(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = admin.Exec("DROP SCHEMA " + schema + " CASCADE")
		_ = admin.Close()
	})
	u, err := url.Parse(base)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()

	client := enttest.Open(t, "postgres", u.String())
	t.Cleanup(func() { _ = client.Close() })
	seed(ctx, t, client)

	db, err := sql.Open("postgres", u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return db
}

func seed(ctx context.Context, t *testing.T, c *ent.Client) {
	t.Helper()
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	course := c.Course.Create().SetLanguage("go").SetProject("kv-store").SetTitle("KV store").SaveX(ctx)
	lesson := func(order int) *ent.Lesson {
		return c.Lesson.Create().SetCourse(course).SetSlug(fmt.Sprintf("l%d", order)).SetOrder(order).
			SetTitle("Lesson").SetMinutes(5).SetXp(10).SaveX(ctx)
	}
	l1, l2 := lesson(1), lesson(2)
	user := func(name string) *ent.User { return c.User.Create().SetEmail(name + "@example.com").SaveX(ctx) }
	ann, bob, cy := user("ann"), user("bob"), user("cy")

	n := 0
	completion := func(u *ent.User, l *ent.Lesson, at time.Time) {
		n++
		_, err := c.Completion.Create().SetUser(u).SetLesson(l).SetIdempotencyKey(fmt.Sprint(n)).
			SetCreatedAt(at.Add(10 * time.Hour)).Save(ctx)
		must(err)
	}
	completion(ann, l1, day(1))
	completion(bob, l1, day(1))
	completion(ann, l2, day(2))
	completion(ann, l2, day(2))
	completion(bob, l1, day(4))

	session := func(u *ent.User, at time.Time) {
		n++
		_, err := c.Session.Create().SetUser(u).SetTokenHash(fmt.Sprint("hash", n)).
			SetExpiresAt(at.AddDate(0, 1, 0)).SetCreatedAt(at).Save(ctx)
		must(err)
	}
	session(ann, day(1).Add(time.Hour))
	session(bob, day(1).Add(2*time.Hour))
	session(ann, day(1).Add(3*time.Hour))
	session(cy, day(3))

	streak := func(u *ent.User, days ...int) {
		for _, d := range days {
			_, err := c.StreakDay.Create().SetUser(u).SetDate(day(d)).Save(ctx)
			must(err)
		}
	}
	streak(ann, 1, 2, 3)
	streak(bob, 1, 3, 5)
	streak(cy, 10, 11, 20)
}

// run executes the named report and returns its rows as strings.
func run(t *testing.T, db *sql.DB, name string) (cols []string, rows [][]string) {
	t.Helper()
	query, err := reports.Queries.ReadFile(name)
	if err != nil {
		t.Fatal(err)
	}
	r, err := db.Query(string(query))
	if err != nil {
		t.Fatalf("%s: %v", name, err)
	}
	defer func() { _ = r.Close() }()
	cols, err = r.Columns()
	if err != nil {
		t.Fatal(err)
	}
	for r.Next() {
		vals := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := r.Scan(ptrs...); err != nil {
			t.Fatal(err)
		}
		row := make([]string, len(cols))
		for i, v := range vals {
			switch x := v.(type) {
			case time.Time:
				row[i] = x.Format("2006-01-02")
			case []byte:
				row[i] = string(x)
			default:
				row[i] = fmt.Sprint(x)
			}
		}
		rows = append(rows, row)
	}
	if err := r.Err(); err != nil {
		t.Fatal(err)
	}
	return cols, rows
}

func TestReports(t *testing.T) {
	db := openSeeded(t)
	tests := []struct {
		file string
		want [][]string
	}{
		{"completions_per_day.sql", [][]string{
			{"2026-01-01", "2", "2"},
			{"2026-01-02", "2", "1"},
			{"2026-01-04", "1", "1"},
		}},
		{"completions_per_lesson.sql", [][]string{
			{"go", "kv-store", "1", "l1", "3", "2"},
			{"go", "kv-store", "2", "l2", "2", "1"},
		}},
		{"sign_ins_per_day.sql", [][]string{
			{"2026-01-01", "2", "3"},
			{"2026-01-03", "1", "1"},
		}},
		// ann (1,2,3) and cy (10,11) have a run of 2 or more days; bob's days
		// 1, 3 and 5 are separated by gaps.
		{"streak_learners.sql", [][]string{{"2"}}},
	}
	for _, tc := range tests {
		t.Run(tc.file, func(t *testing.T) {
			_, got := run(t, db, tc.file)
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("rows = %v, want %v", got, tc.want)
			}
		})
	}
}

// TestNoEmailAddresses checks that no report returns the seeded emails and
// that no query text touches the email column.
func TestNoEmailAddresses(t *testing.T) {
	db := openSeeded(t)
	files, err := reports.Queries.ReadDir(".")
	if err != nil || len(files) == 0 {
		t.Fatalf("no queries: %v", err)
	}
	for _, f := range files {
		query, _ := reports.Queries.ReadFile(f.Name())
		if strings.Contains(strings.ToLower(string(query)), "email") {
			t.Errorf("%s mentions email", f.Name())
		}
		cols, rows := run(t, db, f.Name())
		for _, row := range rows {
			for i, v := range row {
				if strings.Contains(v, "@") {
					t.Errorf("%s column %s returns %q", f.Name(), cols[i], v)
				}
			}
		}
	}
}
