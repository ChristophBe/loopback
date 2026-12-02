import { scoreReview } from './reviewScore'

describe('scoreReview', () => {
  it.each([
    ['all right', [2, 5], [5, 2], { correct: [2, 5], wrong: [], missed: [] }],
    ['none selected', [2, 5], [], { correct: [], wrong: [], missed: [2, 5] }],
    ['only wrong', [2, 5], [1, 3], { correct: [], wrong: [1, 3], missed: [2, 5] }],
    ['only missed', [2, 5, 7], [5], { correct: [5], wrong: [], missed: [2, 7] }],
    ['mixed', [2, 5], [5, 4], { correct: [5], wrong: [4], missed: [2] }],
    ['duplicate flagged lines count once', [2, 2], [2], { correct: [2], wrong: [], missed: [] }],
  ])('%s', (_name, flagged, selected, expected) => {
    expect(scoreReview(flagged, new Set(selected))).toEqual(expected)
  })
})
