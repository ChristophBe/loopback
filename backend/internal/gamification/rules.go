// Package gamification holds the XP, level and daily goal rules.
package gamification

import (
	"bytes"
	"fmt"
	"os"
	"slices"

	"gopkg.in/yaml.v3"
)

// Rules are the gamification rules loaded from api/gamification.yaml.
type Rules struct {
	XpPerLesson int `yaml:"xpPerLesson"`
	// LevelXp is the XP needed to leave each level, starting at level 1. The
	// last entry applies to every later level.
	LevelXp          []int `yaml:"levelXp"`
	DailyGoalLessons int   `yaml:"dailyGoalLessons"`
}

// Load reads and validates the rules file at path.
func Load(path string) (Rules, error) {
	data, err := os.ReadFile(path) //nolint:gosec // path comes from the operator's configuration
	if err != nil {
		return Rules{}, fmt.Errorf("read rules: %w", err)
	}
	var r Rules
	dec := yaml.NewDecoder(bytes.NewReader(data))
	dec.KnownFields(true)
	if err := dec.Decode(&r); err != nil {
		return Rules{}, fmt.Errorf("parse rules: %w", err)
	}
	if r.XpPerLesson < 1 || r.DailyGoalLessons < 1 || len(r.LevelXp) == 0 ||
		slices.ContainsFunc(r.LevelXp, func(xp int) bool { return xp < 1 }) {
		return Rules{}, fmt.Errorf("rules in %s must be positive numbers and levelXp must not be empty", path)
	}
	return r, nil
}

// Progress maps a total XP to the learner's level (starting at 1), the XP
// earned toward the next level and the XP the current level needs in all.
// A negative total counts as zero.
func (r Rules) Progress(totalXP int) (level, xpIntoLevel, xpForLevel int) {
	level = 1
	if len(r.LevelXp) == 0 {
		return level, 0, 0
	}
	remaining := max(totalXP, 0)
	for _, need := range r.LevelXp[:len(r.LevelXp)-1] {
		if remaining < need {
			return level, remaining, need
		}
		remaining -= need
		level++
	}
	last := r.LevelXp[len(r.LevelXp)-1]
	level += remaining / last
	return level, remaining % last, last
}
