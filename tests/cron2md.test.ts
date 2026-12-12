import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'vitest'
import { parse } from '../src/parser'
import { markdown } from '../src/markdown'

test('環境変数、連続コメント、タブ、無効行', () => {
  const data = parse(
    'SHELL = /bin/sh\r\n# one\n# two\n*/5\t0,3 1-5 JAN MON-FRI echo  hi # ok\n# @daily date',
  )
  assert.deepEqual(data.variables, [['SHELL', '/bin/sh']])
  assert.deepEqual(data.jobs[0].description, ['one', 'two'])
  assert.equal(data.jobs[0].command, 'echo  hi # ok')
  assert.equal(data.disabled[0].command, 'date')
  assert.match(markdown(data), /one<br>two[\s\S]*無効なジョブ/)
})

test('システム形式のユーザー列と不正行', () => {
  const data = parse(
    '@reboot root echo ok\n60 * * * * root date\n@weekly root\n0 0 * * * nobody date',
    true,
  )
  assert.deepEqual(data.warnings, [2, 3])
  assert.deepEqual(
    data.jobs.map((j) => j.user),
    ['root', 'nobody'],
  )
  assert.ok(markdown(data).includes('ユーザー'))
})

test('Markdown の表とコード区間を保つ', () => {
  const md = markdown(parse('# <b>|\n@hourly echo `date` | cat'))
  assert.ok(md.includes('\\<b\\>\\|'))
  assert.ok(md.includes('``echo `date` \\| cat``'))
})

function cli(input: string, ...args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'src/index.ts', ...args], {
    input,
    encoding: 'utf8',
  })
}

test('標準入力と警告を分離する', () => {
  const result = cli('bad\n@daily echo ok')
  assert.equal(result.status, 0)
  assert.match(result.stderr, /1 行目/)
  assert.equal(result.stdout, markdown(parse('@daily echo ok')))
})

test('入力エラーとヘルプ', () => {
  const result = cli('', 'missing-file.cron')
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.match(cli('', '--help').stdout, /--system/)
})
