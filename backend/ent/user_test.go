package ent_test

import (
	"context"
	"testing"

	_ "github.com/lib/pq"

	"github.com/ChristophBe/loopback/backend/ent/enttest"
)

func TestCreateUser(t *testing.T) {
	client := enttest.Open(t, "postgres", testDatabaseURL(t))
	t.Cleanup(func() { _ = client.Close() })

	email := uniq(t, "learner") + "@example.com"
	u, err := client.User.Create().SetEmail(email).Save(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if u.Email != email {
		t.Errorf("email = %q", u.Email)
	}
	if u.EmailVerified {
		t.Error("email_verified must default to false")
	}
	if _, err := client.User.Create().SetEmail(email).Save(context.Background()); err == nil {
		t.Error("want a unique violation for a duplicate email")
	}
}
