import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'vitest'
import { readFileSync } from 'node:fs'

const testDist = process.env.CRON2MD_TEST_DIST === '1'
const runBinDirectly = testDist && process.platform !== 'win32'
const executable = runBinDirectly ? './dist/index.js' : process.execPath
const entryArgs = runBinDirectly
  ? []
  : testDist
    ? ['dist/index.js']
    : ['--import', 'tsx', 'src/index.ts']

function cli(input: string, ...args: string[]) {
  const result = spawnSync(executable, [...entryArgs, ...args], {
    input,
    encoding: 'utf8',
  })
  if (result.error) throw result.error
  return result
}

const file = 'tests/fixtures/crontab.txt'
const input = readFileSync(file, 'utf8')
const expected = readFileSync('tests/fixtures/expected.md.txt', 'utf8')

test('ファイル入力の結果を標準出力だけに書き出す', () => {
  const result = cli('', file)
  assert.equal(result.status, 0)
  assert.equal(result.stdout, expected)
  assert.equal(result.stderr, '')
})

test('標準入力と警告を分離する', () => {
  const result = cli(`bad\n${input}`)
  assert.equal(result.status, 0)
  assert.match(result.stderr, /1 行目/)
  assert.equal(result.stdout, expected)
})

test('標準入力の結果を標準出力だけに書き出す', () => {
  const result = cli(input)
  assert.equal(result.status, 0)
  assert.equal(result.stdout, expected)
  assert.equal(result.stderr, '')
})

test('空入力では空のジョブ一覧を出力する', () => {
  const result = cli('')
  assert.equal(result.status, 0)
  assert.equal(result.stderr, '')
  assert.equal(
    result.stdout,
    '# Crontab\n\n## ジョブ一覧\n\n| No. | 説明 | スケジュール | コマンド |\n| ---: | --- | --- | --- |\n',
  )
})

test.each([
  { name: '存在しないファイル', args: ['missing-file.cron'], message: /ENOENT/ },
  { name: '不明なオプション', args: ['--unknown'], message: /--unknown/ },
  { name: '引数過多', args: [file, file], message: /Usage:/ },
])('$name の場合は標準エラーだけに出力する', ({ args, message }) => {
  const result = cli('', ...args)
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.match(result.stderr, message)
})

test('ヘルプを表示する', () => {
  const result = cli('', '--help')
  assert.equal(result.status, 0)
  assert.match(result.stdout, /--system/)
  assert.equal(result.stderr, '')
})
