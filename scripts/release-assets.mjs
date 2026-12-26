import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const tagPattern = /^v\d+\.\d+\.\d+(?:\.\d+)?$/
const section =
  /<!-- cose-downloads ([a-f0-9]{40}) ([a-f0-9]{64}) -->[\s\S]*?<!-- \/cose-downloads -->/
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })

// AMO repacks the ZIP and adds META-INF. Hash the sorted files, ignoring ZIP metadata.
export function firefoxDigest(file, version, signed = false) {
  const unzip = (...args) => execFileSync('unzip', args, { maxBuffer: 32 * 1024 * 1024 })
  const read = name => unzip('-p', file, name)
  const entries = unzip('-Z1', file).toString().trimEnd().split('\n').sort()
  if (
    new Set(entries).size !== entries.length ||
    entries.some(
      name => !/^[\w./-]+$/.test(name) || name.startsWith('/') || name.split('/').includes('..')
    )
  )
    throw new Error('Invalid Firefox archive paths')
  const manifest = JSON.parse(read('manifest.json'))
  if (
    manifest.version !== version ||
    manifest.browser_specific_settings?.gecko?.id !== 'cose@doocs.org'
  )
    throw new Error('Unexpected Firefox manifest')
  if (signed && (!entries.includes('META-INF/mozilla.rsa') || !read('META-INF/mozilla.rsa').length))
    throw new Error('Missing Mozilla signature')
  const hash = createHash('sha256')
  for (const name of entries) {
    if (name.endsWith('/') || name.startsWith('META-INF/')) continue
    hash.update(name + '\0').update(createHash('sha256').update(read(name)).digest())
  }
  return hash.digest('hex')
}

function has(release, suffix) {
  return release.assets.some(
    a => a.state === 'uploaded' && a.name === `cose-${release.tag_name.slice(1)}-${suffix}`
  )
}

export function pendingFirefox(releases) {
  return releases.flatMap(r => {
    if (
      r.draft ||
      r.prerelease ||
      !tagPattern.test(r.tag_name) ||
      !has(r, 'chromium.zip') ||
      has(r, 'firefox.xpi')
    )
      return []
    const match = r.body?.match(section)
    return match ? [{ tag: r.tag_name, sha: match[1], digest: match[2] }] : []
  })
}

export function releaseNotes(release, sha, digest) {
  const tag = release.tag_name
  const body = release.body || ''
  const previous = body.match(section)
  if (
    !tagPattern.test(tag) ||
    !/^[a-f0-9]{40}$/.test(sha) ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    !has(release, 'chromium.zip')
  )
    throw new Error('Invalid release metadata')
  if (previous && (sha !== previous[1] || digest !== previous[2]))
    throw new Error('Tested Firefox package or release commit changed')
  const link = suffix => {
    const name = `cose-${tag.slice(1)}-${suffix}`
    return `[${name}](${release.html_url.replace('/releases/tag/', '/releases/download/')}/${name})`
  }
  const rows = [
    `<!-- cose-downloads ${sha} ${digest} -->`,
    '## 下载与安装',
    '',
    `- **Chrome / Edge** · 下载 ${link('chromium.zip')} 并解压，在扩展管理页开启开发者模式，选择「加载已解压的扩展程序」并选中解压目录。`,
    has(release, 'firefox.xpi')
      ? `- **Firefox** · 用 Firefox 打开 Mozilla 已签名的 ${link('firefox.xpi')}。如果文件已下载，在 \`about:addons\` 的齿轮菜单中选择「从文件安装附加组件」。`
      : '- **Firefox** · 本版的 Mozilla 签名包尚未提供，签名并验证后会补充到此处。',
  ]
  if (has(release, 'safari-web.zip'))
    rows.push(
      `- **Safari（开发者）** · ${link('safari-web.zip')} 仅含 Web 扩展资源。解压后需用 Xcode 转换、构建并签名宿主应用，无法直接安装此 ZIP。`
    )
  rows.push('<!-- /cose-downloads -->')
  const block = rows.join('\n')
  return previous ? body.replace(section, () => block) : block + '\n\n' + body
}

function main() {
  const [command, file] = process.argv.slice(2)
  const { GH_REPO, RELEASE_TAG: tag, RELEASE_SHA: sha, FIREFOX_DIGEST: digest } = process.env
  const api = `repos/${GH_REPO}/releases`
  if (command === 'pending') {
    if (tag && !tagPattern.test(tag)) throw new Error('Expected a tag such as v1.3.20')
    const releases = tag
      ? [JSON.parse(gh('api', api + '/tags/' + tag))]
      : JSON.parse(gh('api', '--paginate', '--slurp', api + '?per_page=100')).flat()
    console.log(JSON.stringify(pendingFirefox(releases)))
    return
  }
  if (!tagPattern.test(tag)) throw new Error('Invalid release tag')
  if (command === 'verify') {
    if (firefoxDigest(file, tag.slice(1), true) !== digest)
      throw new Error('Signed XPI differs from the tested Firefox package')
    return
  }
  if (command !== 'notes') throw new Error('Expected pending, verify or notes')
  const release = JSON.parse(gh('api', api + '/tags/' + tag))
  const previous = release.body?.match(section)
  const expected = file ? firefoxDigest(file, tag.slice(1)) : previous?.[2]
  // Older releases never recorded a fingerprint.
  if (!expected) return
  const body = releaseNotes(release, sha, expected)
  if (body !== release.body)
    gh('api', '--method', 'PATCH', api + '/' + release.id, '-f', 'body=' + body, '--silent')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
