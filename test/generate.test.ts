import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { generateWrapped, onceEach, withPrivateOrgs } from '../src/wrapped/generate.js'
import type { Rest } from '../src/wrapped/github.js'
import { commit, repo } from './fixtures.js'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

test('private mode refuses to describe an account other than the token owner', async () => {
  globalThis.fetch = (async () => Response.json({ data: { viewer: { login: 'token-owner' } } })) as typeof fetch
  await assert.rejects(generateWrapped('t', 'someone-else', 2026, { private: true }), /your own account/)
})

test('an org reached only through private repos is shown only when membership is public', async () => {
  const rest: Rest = async (path) => new Response(null, { status: path.includes('/orgs/open-org/') ? 204 : 404 })
  const repos = [repo('open-org/x', true), repo('hidden-org/y', true)]
  const commits = [commit('open-org/x', '2026-02-01T00:00:00Z'), commit('hidden-org/y', '2026-02-01T00:00:00Z'), commit('hidden-org/y', '2026-02-02T00:00:00Z')]
  const orgs = await withPrivateOrgs(rest, 'me', [], repos, commits)
  assert.deepEqual(orgs.map((org) => [org.name, org.contributions]), [['open-org', 1]])
})

test('a commit that shows up in a fork and its upstream counts once', () => {
  const shared = commit('upstream/x', '2026-02-01T00:00:00Z')
  const lists = onceEach([[shared, commit('upstream/x', '2026-02-02T00:00:00Z')], [{ ...shared, repo: 'me/x-fork' }]])
  assert.deepEqual(lists.map((list) => list.length), [2, 0])
})
