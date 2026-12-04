// Validates content files against the schemas in api/schemas.
// Lessons are Markdown files with YAML front matter. Quizzes, flashcards and reviews
// are JSON files. The "type" field selects the schema for a JSON file.
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'

import Ajv from 'ajv'
import matter from 'gray-matter'

export const root = new URL('..', import.meta.url).pathname

const load = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const ajv = new Ajv({ allErrors: true, strict: true })
const lessonSchema = load('api/schemas/lesson.schema.json')

const lesson = ajv.compile(lessonSchema)
const checkResult = ajv.compile(load('api/schemas/check-result.schema.json'))
// JSON content, selected by its "type" field.
const exercises = {
  quiz: ajv.compile(load('api/schemas/quiz.schema.json')),
  flashcard: ajv.compile(load('api/schemas/flashcard.schema.json')),
  review: ajv.compile(load('api/schemas/review.schema.json')),
}

export const requiredBodySections = lessonSchema.definitions.requiredBodySections.const

export function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

// Turns an Ajv error into "<field> <message>", naming the offending field.
function describe(e) {
  const path = e.instancePath.split('/').slice(1).join('.')
  const extra = e.params.missingProperty ?? e.params.additionalProperty
  const field = [path, extra].filter(Boolean).join('.') || '(root)'
  return { field, message: e.message }
}

function schemaProblems(validate, data) {
  return validate(data) ? [] : validate.errors.map(describe)
}

// Level-2 headings outside fenced code blocks.
function headings(body) {
  let fence = false
  const found = []
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    else if (!fence && /^## /.test(line)) found.push(line.slice(3).trim())
  }
  return found
}

function bodyProblems(body) {
  const found = headings(body)
  const problems = requiredBodySections
    .filter((s) => !found.includes(s))
    .map((s) => ({ field: 'body', message: `is missing the section "## ${s}"` }))
  const order = found.filter((h) => requiredBodySections.includes(h))
  if (!problems.length && requiredBodySections.some((s, i) => order[i] !== s)) {
    problems.push({ field: 'body', message: `must contain the sections ${requiredBodySections.map((s) => `"## ${s}"`).join(', ')} in this order` })
  }
  return problems
}

// The schema cannot relate flaggedLines to code.source, so check here that each flagged line exists and is flagged once.
function reviewProblems(data) {
  const lines = data.code.source.replace(/\n$/, '').split('\n').length
  const seen = new Set()
  const problems = []
  data.flaggedLines.forEach(({ line }, i) => {
    const field = `flaggedLines.${i}.line`
    if (line > lines) problems.push({ field, message: `must be at most ${lines}, the number of lines in code.source` })
    else if (seen.has(line)) problems.push({ field, message: `flags line ${line} more than once` })
    seen.add(line)
  })
  return problems
}

// Directories next to a lesson that hold files of the lesson, not lessons or exercises.
const lessonFileDirs = ['solutions', 'starter', 'tests']

// True for UTF-8 text without NUL bytes, the same rule as the importer.
function isText(buf) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return false
  }
  return !buf.includes(0)
}

// Checks the starterFiles and testFiles directories of a lesson in lessonDir: each holds only
// files listed in ownedFiles, and every ownedFiles entry is in one of them.
function lessonFileProblems(data, lessonDir) {
  const dirs = [['starterFiles', data.starterFiles], ['testFiles', data.testFiles]].filter(([, d]) => typeof d === 'string')
  if (!dirs.length || !Array.isArray(data.ownedFiles)) return []
  const problems = []
  const present = new Set()
  for (const [field, dir] of dirs) {
    const root = join(lessonDir, dir)
    let files
    try {
      files = walk(root).map((f) => relative(root, f).split(sep).join('/'))
    } catch {
      problems.push({ field, message: `directory "${dir}" does not exist` })
      continue
    }
    for (const f of files) {
      if (!data.ownedFiles.includes(f)) problems.push({ field, message: `file "${f}" in "${dir}" is not listed in ownedFiles` })
      else if (!lstatSync(join(root, f)).isFile()) problems.push({ field, message: `"${f}" in "${dir}" is not a regular file` })
      else if (!isText(readFileSync(join(root, f)))) problems.push({ field, message: `file "${f}" in "${dir}" is not UTF-8 text` })
      else present.add(f)
    }
  }
  const where = dirs.length === 2 ? 'starterFiles and testFiles directories' : `${dirs[0][0]} directory`
  for (const f of data.ownedFiles) {
    if (!present.has(f)) problems.push({ field: 'ownedFiles', message: `file "${f}" is missing from the ${where}` })
  }
  return problems
}

// Returns [{ field, message }] for one content file. An empty array means valid.
export function validateFile(file) {
  return validateText(readFileSync(file, 'utf8'), file.endsWith('.md'), dirname(file))
}

// Validates the text of a lesson (markdown) or of a JSON exercise. The starter and test
// directories of a lesson are only checked when lessonDir, the directory of the lesson file, is given.
export function validateText(text, markdown, lessonDir) {
  if (markdown) {
    const { data, content } = matter(text)
    const problems = [...schemaProblems(lesson, data), ...bodyProblems(content)]
    return problems.length || !lessonDir ? problems : lessonFileProblems(data, lessonDir)
  }
  let data
  try {
    data = JSON.parse(text)
  } catch (e) {
    return [{ field: '(root)', message: `is not valid JSON: ${e.message}` }]
  }
  const validate = Object.hasOwn(exercises, data?.type) ? exercises[data.type] : undefined
  if (!validate) {
    return [{ field: 'type', message: 'must be one of quiz, flashcard, review' }]
  }
  const problems = schemaProblems(validate, data)
  return problems.length || data.type !== 'review' ? problems : reviewProblems(data)
}

// template-* directories hold the learner template repos. The directories in lessonFileDirs hold the files of
// lessons (reference solutions, starter code and tests), not content.
export const isContentPath = (contentDir, file) => {
  const segments = relative(contentDir, file).split(sep)
  return !segments[0].startsWith('template-') && !segments.includes('solutions') && !lessonFileDirs.includes(segments[2])
}

// Validates every content file under dir, plus the check-result fixtures.
export function validateTree(contentDir = join(root, 'content'), fixtureDir = join(root, 'api/schemas/fixtures')) {
  const failures = []
  const files = walk(contentDir)
    .filter((f) => isContentPath(contentDir, f))
    .filter((f) => /\.(md|json)$/.test(f))
  for (const file of files) {
    for (const p of validateFile(file)) failures.push({ file: relative(root, file), ...p })
  }
  const fixtures = walk(fixtureDir).filter((f) => f.endsWith('.json'))
  for (const file of fixtures) {
    for (const p of schemaProblems(checkResult, JSON.parse(readFileSync(file, 'utf8')))) {
      failures.push({ file: relative(root, file), ...p })
    }
  }
  return { failures, files: files.length, fixtures: fixtures.length }
}

// Fenced examples in a doc are marked with `<!-- example: <type> -->` on the line before the fence.
const exampleRe = /<!-- example: (\w+) -->\n(`{3,}|~{3,})\w*\n([\s\S]*?)\n\2$/gm

export function docExamples(docFile) {
  return [...readFileSync(docFile, 'utf8').matchAll(exampleRe)].map((m) => ({ type: m[1], text: m[3] + '\n' }))
}

// Validates every marked example in a doc and requires one for each content type.
export function validateDoc(docFile = join(root, 'docs/content-format.md')) {
  const file = relative(root, docFile)
  const examples = docExamples(docFile)
  const failures = []
  for (const type of ['lesson', 'quiz', 'flashcard', 'review']) {
    const n = examples.filter((e) => e.type === type).length
    if (n !== 1) failures.push({ file, field: 'examples', message: `must contain exactly one "${type}" example, found ${n}` })
  }
  for (const e of examples) {
    const problems = validateText(e.text, e.type === 'lesson')
    if (!problems.length && e.type !== 'lesson' && JSON.parse(e.text).type !== e.type) {
      problems.push({ field: 'type', message: `must be "${e.type}" in the ${e.type} example` })
    }
    for (const p of problems) failures.push({ file, ...p, message: `${p.message} (${e.type} example)` })
  }
  return { failures, examples: examples.length }
}
