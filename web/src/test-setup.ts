import '@testing-library/jest-dom/vitest'

// jsdom has no matchMedia: report the dark system theme and no preference changes.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList
