import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { buildSlides, slideText } from '../src/story/slides.js'
import { buildWrapped } from '../src/wrapped/insights.js'
import { EMPTY, commit, profile, repo } from './fixtures.js'

const SECRET_REPO = 'acme/secret-billing'
const SECRET_MESSAGE = 'rotate the payroll key'

const privateStory = () => {
  const secret = commit(SECRET_REPO, '2026-01-02T15:00:00Z', { message: SECRET_MESSAGE })
  const wrapped = buildWrapped({
    ...EMPTY,
    year: 2026,
    profile: profile([repo(SECRET_REPO, true), repo('me/open-thing', false)]),
    commits: [
      secret,
      commit(SECRET_REPO, '2026-03-01T15:00:00Z'),
      commit(SECRET_REPO, '2026-03-02T15:00:00Z'),
      commit('me/open-thing', '2026-04-01T15:00:00Z'),
    ],
    private: true,
  })
  return { wrapped, secret }
}

describe('private repositories never leak into a saved story', () => {
  test('names, SHAs and messages of private repos are absent from the stored JSON', () => {
    const { wrapped, secret } = privateStory()
    const stored = JSON.stringify(wrapped)
    assert.ok(!stored.includes('secret-billing'), 'private repo name leaked')
    assert.ok(!stored.includes(SECRET_MESSAGE), 'private commit message leaked')
    assert.ok(!stored.includes(secret.sha), 'private SHA leaked')
  })

  test('private work still counts', () => {
    const { wrapped } = privateStory()
    assert.equal(wrapped.totals.commits, 4)
    assert.equal(wrapped.totals.repos, 2)
    assert.deepEqual(wrapped.topRepos[0], { name: null, commits: 3, language: 'TypeScript' })
    assert.equal(wrapped.firstCommit?.repo, null)
    assert.equal(wrapped.firstCommit?.at, Date.parse('2026-01-02T15:00:00Z'))
    assert.equal(wrapped.private, true)
  })

  test('slides say "a private repo" and never the real name, in every slide text', () => {
    const { wrapped } = privateStory()
    const slides = buildSlides(wrapped, 'es')
    // Ranking rows are not part of slideText, so read every block as it will be drawn.
    const text = JSON.stringify(slides)
    assert.ok(text.includes('un repo privado'))
    assert.ok(text.includes('Privado · TypeScript'))
    assert.ok(text.includes('Fue en un repo privado.'))
    assert.ok(!text.includes('secret-billing'))
  })

  test('public repos keep their names', () => {
    const wrapped = buildWrapped({
      ...EMPTY,
      year: 2026,
      profile: profile([repo('me/open-thing', false)]),
      commits: [commit('me/open-thing', '2026-04-01T15:00:00Z', { message: 'hello' })],
    })
    assert.equal(wrapped.topRepos[0]?.name, 'me/open-thing')
    assert.equal(wrapped.firstCommit?.message, 'hello')
    assert.equal(wrapped.private, false)
  })
})

describe('commit numbers', () => {
  test('merge commits are left out of commits, lines, clock and the first commit', () => {
    const wrapped = buildWrapped({
      ...EMPTY,
      year: 2026,
      profile: profile([repo('me/a', false)]),
      commits: [
        commit('me/a', '2026-01-01T03:00:00Z', { merge: true, additions: 5000, deletions: 5000, message: 'Merge pull request #1' }),
        commit('me/a', '2026-02-01T15:00:00Z', { additions: 7, deletions: 3, message: 'real' }),
      ],
    })
    assert.equal(wrapped.totals.commits, 1)
    assert.equal(wrapped.totals.additions, 7)
    assert.equal(wrapped.totals.deletions, 3)
    assert.equal(wrapped.clock.hours.reduce((sum, value) => sum + value, 0), 1)
    assert.equal(wrapped.firstCommit?.message, 'real')
  })

  test('the repos slide shows total commits and lines', () => {
    const wrapped = buildWrapped({
      ...EMPTY,
      year: 2026,
      profile: profile([repo('me/a', false)]),
      commits: [commit('me/a', '2026-02-01T15:00:00Z', { additions: 1200, deletions: 30 })],
    })
    const repos = buildSlides(wrapped, 'en').find((slide) => slide.id === 'repos')
    assert.ok(repos && slideText(repos).includes('1 commits in all: +1,200 and −30 lines of code.'))
  })

  test('stories saved before this change (no lines, no mode) still render', () => {
    const wrapped = buildWrapped({ ...EMPTY, year: 2026, profile: profile([repo('me/a', false)]), commits: [commit('me/a', '2026-02-01T15:00:00Z')] })
    const { additions: _a, deletions: _d, ...totals } = wrapped.totals
    const old = { ...wrapped, totals, private: undefined }
    assert.doesNotThrow(() => buildSlides(old, 'es'))
  })
})

describe('languages', () => {
  test('a repo that is mostly HTML by size but where you only touched TypeScript counts as TypeScript', () => {
    const site = repo('me/site', false, [['HTML', 900], ['TypeScript', 100]])
    const wrapped = buildWrapped({
      ...EMPTY,
      year: 2026,
      profile: profile([site]),
      commits: [commit('me/site', '2026-02-01T15:00:00Z'), commit('me/site', '2026-02-02T15:00:00Z')],
      files: { 'me/site': ['src/a.ts', 'src/b.tsx', 'package-lock.json', 'README.md'] },
    })
    assert.deepEqual(wrapped.languages.top, [{ name: 'TypeScript', share: 1 }])
  })

  test('private repos count toward languages', () => {
    const wrapped = buildWrapped({
      ...EMPTY,
      year: 2026,
      profile: profile([repo('acme/kt', true, [['Kotlin', 1]]), repo('me/php', false, [['PHP', 1]])]),
      commits: [
        commit('acme/kt', '2026-02-01T15:00:00Z'),
        commit('acme/kt', '2026-02-02T15:00:00Z'),
        commit('acme/kt', '2026-02-03T15:00:00Z'),
        commit('me/php', '2026-02-04T15:00:00Z'),
      ],
      private: true,
    })
    assert.deepEqual(wrapped.languages.top, [{ name: 'Kotlin', share: 0.75 }, { name: 'PHP', share: 0.25 }])
  })
})

describe('wording', () => {
  test('one language and one repo read naturally, and 99.9% private is not "100%"', () => {
    const wrapped = buildWrapped({ ...EMPTY, year: 2026, profile: { ...profile([repo('me/a', false, [['PHP', 1]])]), privateContributions: 999, contributions: 1000 }, commits: [commit('me/a', '2026-02-01T15:00:00Z')] })
    const text = buildSlides(wrapped, 'es').map(slideText).join(' | ')
    assert.ok(text.includes('Todos tus commits de este año fueron en PHP.'))
    assert.ok(!text.includes('otros 0'))
    assert.ok(text.includes('1 commits, todos en me/a.'))
    assert.ok(!text.includes('1 repos'))
    assert.ok(text.includes('el >99% en privado'))
  })
})
