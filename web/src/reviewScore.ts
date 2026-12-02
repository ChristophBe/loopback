export type ReviewScore = {
  /** Selected lines that are flagged. */
  correct: number[]
  /** Selected lines that are not flagged. */
  wrong: number[]
  /** Flagged lines the learner did not select. */
  missed: number[]
}

/** Scores the selected line numbers against the flagged ones. Each list is sorted ascending. */
export function scoreReview(
  flagged: readonly number[],
  selected: ReadonlySet<number>,
): ReviewScore {
  const flaggedSet = new Set(flagged)
  const byLine = (a: number, b: number) => a - b
  return {
    correct: [...selected].filter((n) => flaggedSet.has(n)).sort(byLine),
    wrong: [...selected].filter((n) => !flaggedSet.has(n)).sort(byLine),
    missed: [...flaggedSet].filter((n) => !selected.has(n)).sort(byLine),
  }
}
