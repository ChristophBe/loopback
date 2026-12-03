import type { ReactNode } from 'react'

export type IllustrationName =
  | 'build'
  | 'environment'
  | 'loop'
  | 'lesson'
  | 'review'
  | 'quiz'
  | 'flashcards'
  | 'architecture'
  | 'write-lesson'
  | 'pick-issue'
  | 'build-trainer'
  | 'report'
  | 'loop-mark'

/*
 * Line art on a 96 x 96 grid. Strokes come from the stylesheet (2px, square caps, mitered joins,
 * `currentColor`), as in brand/logo. The only fills are cursor blocks, in `currentColor`.
 */
export const shapes: Record<IllustrationName, ReactNode> = {
  // Blocks stacking into a tower.
  build: (
    <>
      <rect x="14" y="68" width="68" height="16" />
      <rect x="22" y="52" width="52" height="16" />
      <rect x="32" y="36" width="32" height="16" />
      <rect x="40" y="20" width="16" height="16" />
    </>
  ),
  // An IDE: sidebar, editor lines and a terminal strip.
  environment: (
    <>
      <rect x="8" y="12" width="80" height="72" />
      <path d="M8 26 H88 M30 26 V62 M8 62 H88" />
      <path d="M14 36 H24 M14 46 H24 M14 56 H24" />
      <path d="M38 36 H72 M38 46 H62 M38 56 H76" />
      <path d="M14 68 L20 72 L14 76" />
      <rect x="26" y="73" width="10" height="3" fill="currentColor" />
    </>
  ),
  // A loop arrow around a five minute dial.
  loop: (
    <>
      <path d="M32 72 H80 V20 H16 V44" />
      <path d="M8 38 L16 46 L24 38" />
      <circle cx="48" cy="46" r="14" />
      <path d="M48 36 V46 H56" />
    </>
  ),
  // Code between brackets, with a cursor.
  lesson: (
    <>
      <path d="M30 18 H18 V78 H30" />
      <path d="M66 18 H78 V78 H66" />
      <path d="M34 34 H62 M34 46 H54" />
      <path d="M34 58 L42 64 L34 70" />
      <rect x="48" y="63" width="12" height="4" fill="currentColor" />
    </>
  ),
  // A magnifier over code, with a tick.
  review: (
    <>
      <path d="M10 26 H46 M10 40 H34 M10 54 H28 M10 68 H40" />
      <circle cx="58" cy="48" r="22" />
      <path d="M74 64 L88 78" />
      <path d="M48 48 L55 55 L68 41" />
    </>
  ),
  // A prompt field under a question mark.
  quiz: (
    <>
      <path d="M36 22 V12 H58 V28 H46 V38" />
      <path d="M46 46 V50" />
      <rect x="8" y="58" width="80" height="28" />
      <path d="M18 66 L26 72 L18 78" />
      <rect x="34" y="71" width="12" height="4" fill="currentColor" />
    </>
  ),
  // Two cards, one behind the other.
  flashcards: (
    <>
      <path d="M18 38 V20 H88 V62 H66" />
      <rect x="8" y="38" width="58" height="46" />
      <path d="M18 54 H56 M18 68 H42" />
    </>
  ),
  // Three boxes joined by lines.
  architecture: (
    <>
      <rect x="32" y="8" width="32" height="22" />
      <rect x="6" y="64" width="32" height="22" />
      <rect x="58" y="64" width="32" height="22" />
      <path d="M48 30 V47 M22 64 V47 H74 V64" />
    </>
  ),
  // A document with a prompt and a cursor.
  'write-lesson': (
    <>
      <path d="M22 8 H58 L76 26 V88 H22 Z" />
      <path d="M58 8 V26 H76" />
      <path d="M32 44 L40 50 L32 56" />
      <rect x="46" y="49" width="14" height="4" fill="currentColor" />
      <path d="M32 70 H66" />
    </>
  ),
  // A checklist with one box ticked.
  'pick-issue': (
    <>
      <rect x="10" y="14" width="18" height="18" />
      <path d="M14 23 L18 27 L25 19" />
      <path d="M40 23 H86" />
      <rect x="10" y="40" width="18" height="18" />
      <path d="M40 49 H78" />
      <rect x="10" y="66" width="18" height="18" />
      <path d="M40 75 H82" />
    </>
  ),
  // Three layers.
  'build-trainer': (
    <>
      <path d="M48 14 L86 32 L48 50 L10 32 Z" />
      <path d="M10 46 L48 64 L86 46" />
      <path d="M10 60 L48 78 L86 60" />
    </>
  ),
  // A bug.
  report: (
    <>
      <circle cx="48" cy="26" r="9" />
      <rect x="34" y="35" width="28" height="40" />
      <path d="M34 46 H20 M34 58 H20 M62 46 H76 M62 58 H76" />
      <path d="M34 70 L24 80 M62 70 L72 80 M42 19 L36 11 M54 19 L60 11" />
      <path d="M48 44 V62" />
    </>
  ),
  // The brand mark inside a loop.
  'loop-mark': (
    <>
      <path d="M86 66 V86 H10 V10 H86 V46" />
      <path d="M79 40 L86 48 L93 40" />
      <path d="M30 34 L50 48 L30 62" />
      <rect x="52" y="60" width="18" height="6" fill="currentColor" />
    </>
  ),
}
