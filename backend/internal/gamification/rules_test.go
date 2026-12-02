package gamification_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/ChristophBe/loopback/backend/internal/gamification"
)

func TestLoadRepoRules(t *testing.T) {
	r, err := gamification.Load("../../../api/gamification.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if r.XpPerLesson != 50 {
		t.Errorf("XpPerLesson = %d, want 50", r.XpPerLesson)
	}
	if len(r.LevelXp) == 0 {
		t.Error("LevelXp is empty")
	}
}

func TestLoadRejectsNonPositive(t *testing.T) {
	path := filepath.Join(t.TempDir(), "rules.yaml")
	if err := os.WriteFile(path, []byte("xpPerLesson: 0\nlevelXp: [1]\ndailyGoalLessons: 1\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := gamification.Load(path); err == nil {
		t.Fatal("want an error for xpPerLesson 0")
	}
}

func TestLoadRejectsBadLevelXp(t *testing.T) {
	for name, levels := range map[string]string{"empty": "[]", "zero": "[500, 0]", "missing": ""} {
		t.Run(name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "rules.yaml")
			content := "xpPerLesson: 1\ndailyGoalLessons: 1\n"
			if levels != "" {
				content += "levelXp: " + levels + "\n"
			}
			if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
				t.Fatal(err)
			}
			if _, err := gamification.Load(path); err == nil {
				t.Fatal("want an error")
			}
		})
	}
}

func TestProgress(t *testing.T) {
	r := gamification.Rules{LevelXp: []int{500, 600, 700}}
	tests := []struct {
		name                  string
		total                 int
		level, into, forLevel int
	}{
		{"zero is the start of level 1", 0, 1, 0, 500},
		{"first level, mid", 499, 1, 499, 500},
		{"exact boundary starts level 2", 500, 2, 0, 600},
		{"second level, mid", 1000, 2, 500, 600},
		{"exact boundary starts level 3", 1100, 3, 0, 700},
		{"exact boundary starts the repeating level", 1800, 4, 0, 700},
		{"inside the repeating levels", 1800 + 700 + 5, 5, 5, 700},
		{"very high total", 1_000_000_000, 1428572, 600, 700},
		{"negative counts as zero", -10, 1, 0, 500},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			level, into, forLevel := r.Progress(tt.total)
			if level != tt.level || into != tt.into || forLevel != tt.forLevel {
				t.Errorf("Progress(%d) = %d, %d, %d; want %d, %d, %d",
					tt.total, level, into, forLevel, tt.level, tt.into, tt.forLevel)
			}
		})
	}
}

func TestProgressSingleEntry(t *testing.T) {
	level, into, forLevel := gamification.Rules{LevelXp: []int{100}}.Progress(250)
	if level != 3 || into != 50 || forLevel != 100 {
		t.Errorf("got %d, %d, %d; want 3, 50, 100", level, into, forLevel)
	}
}

func TestProgressWithoutLevels(t *testing.T) {
	level, into, forLevel := gamification.Rules{}.Progress(10)
	if level != 1 || into != 0 || forLevel != 0 {
		t.Errorf("got %d, %d, %d; want 1, 0, 0", level, into, forLevel)
	}
}

func TestLoadRejectsUnknownKey(t *testing.T) {
	path := filepath.Join(t.TempDir(), "rules.yaml")
	content := "xpPerLesson: 1\nxpPerLevel: 500\nlevelXp: [1]\ndailyGoalLessons: 1\n"
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := gamification.Load(path); err == nil {
		t.Fatal("want an error for the unknown key xpPerLevel")
	}
}
