import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { firefoxDigest, pendingFirefox, releaseNotes } from '../scripts/release-assets.mjs'

const sha = 'a'.repeat(40)
const digest = 'b'.repeat(64)
const asset = suffix => ({ name: `cose-1.3.20-${suffix}`, state: 'uploaded' })
const release = {
  tag_name: 'v1.3.20',
  html_url: 'https://github.com/doocs/cose/releases/tag/v1.3.20',
  body: "## What's Changed\n\n* Keep this changelog\n",
  assets: [asset('chromium.zip'), asset('safari-web.zip'), asset('firefox.zip')],
}

test('installation links follow uploaded assets and preserve surrounding notes on retries', () => {
  const body = releaseNotes(release, sha, digest)
  const base = 'https://github.com/doocs/cose/releases/download/v1.3.20/cose-1.3.20-'
  assert.ok(body.endsWith(release.body))
  assert.ok(body.includes(base + 'chromium.zip'))
  assert.ok(body.includes(base + 'safari-web.zip'))
  assert.ok(!body.includes(base + 'firefox'))
  assert.equal(releaseNotes({ ...release, body }, sha, digest), body)

  const signed = {
    ...release,
    body: 'Intro\n' + body,
    assets: [...release.assets, asset('firefox.xpi')],
  }
  const updated = releaseNotes(signed, sha, digest)
  assert.ok(updated.startsWith('Intro\n') && updated.endsWith(release.body))
  assert.ok(updated.includes(base + 'firefox.xpi'))
  assert.equal(releaseNotes({ ...signed, body: updated }, sha, digest), updated)
  assert.throws(() => releaseNotes(signed, 'c'.repeat(40), digest), /changed/)
  assert.throws(() => releaseNotes(signed, sha, 'c'.repeat(64)), /changed/)
})

test('only public, tracked releases awaiting a signed XPI are selected', () => {
  const pending = { ...release, body: releaseNotes(release, sha, digest) }
  const candidates = [
    release,
    { ...pending, draft: true },
    { ...pending, prerelease: true },
    { ...pending, assets: [] },
    { ...pending, assets: [...release.assets, asset('firefox.xpi')] },
    pending,
  ]
  assert.deepEqual(pendingFirefox(candidates), [{ tag: 'v1.3.20', sha, digest }])
})

test('Firefox verification accepts repacking but rejects missing signatures and changed files', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'cose-firefox-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const write = (name, data) => writeFileSync(join(cwd, name), data)
  function zip(name, ...files) {
    execFileSync('zip', ['-q', name, ...files], { cwd })
    return join(cwd, name)
  }
  const manifest = {
    version: '1.3.20',
    browser_specific_settings: { gecko: { id: 'cose@doocs.org' } },
  }
  write('manifest.json', JSON.stringify(manifest))
  write('app.js', 'original')
  const unsigned = zip('tested.zip', 'manifest.json', 'app.js')
  const expected = firefoxDigest(unsigned, '1.3.20')
  assert.throws(() => firefoxDigest(unsigned, '1.3.20', true), /signature/)
  assert.throws(() => firefoxDigest(unsigned, '1.3.21'), /manifest/)

  mkdirSync(join(cwd, 'META-INF'))
  write('META-INF/mozilla.rsa', 'fixture')
  const pack = name => zip(name, 'app.js', 'META-INF/mozilla.rsa', 'manifest.json')
  assert.equal(firefoxDigest(pack('signed.xpi'), '1.3.20', true), expected)

  write('app.js', 'changed')
  const check = spawnSync(
    process.execPath,
    ['scripts/release-assets.mjs', 'verify', pack('changed.xpi')],
    {
      cwd: new URL('../', import.meta.url),
      env: { PATH: process.env.PATH, RELEASE_TAG: 'v1.3.20', FIREFOX_DIGEST: expected },
      encoding: 'utf8',
    }
  )
  assert.equal(check.status, 1)
  assert.match(check.stderr, /differs from the tested Firefox package/)

  manifest.browser_specific_settings.gecko.id = 'other@example.org'
  write('manifest.json', JSON.stringify(manifest))
  assert.throws(() => firefoxDigest(pack('other.xpi'), '1.3.20', true), /manifest/)
})
