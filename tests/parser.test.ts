import assert from 'node:assert/strict'
import { test } from 'vitest'
import { parse } from '../src/parser'

test('環境変数、連続コメント、タブ、無効行', () => {
  const data = parse(
    'SHELL = /bin/sh\r\n# one\n# two\n*/5\t0,3 1-5 JAN MON-FRI echo  hi # ok\n# @daily date',
  )
  assert.deepEqual(data.variables, [['SHELL', '/bin/sh']])
  assert.deepEqual(data.jobs[0].description, ['one', 'two'])
  assert.equal(data.jobs[0].command, 'echo  hi # ok')
  assert.equal(data.disabled[0].command, 'date')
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
})

test('空入力はジョブも警告も返さない', () => {
  assert.deepEqual(parse(''), {
    system: false,
    variables: [],
    jobs: [],
    disabled: [],
    warnings: [],
  })
})

const fields = [
  { name: '分', min: 0, max: 59 },
  { name: '時', min: 0, max: 23 },
  { name: '日', min: 1, max: 31 },
  { name: '月', min: 1, max: 12 },
  { name: '曜日', min: 0, max: 7 },
]

fields.forEach(({ name, min, max }, index) => {
  test.each([min, max, min - 1, max + 1])(`${name} が %i の場合`, (value) => {
    const parts = ['*', '*', '*', '*', '*']
    parts[index] = String(value)
    const schedule = parts.join(' ')
    const data = parse(`${schedule} date`)
    const valid = value === min || value === max
    assert.deepEqual(
      data.jobs.map((job) => job.schedule),
      valid ? [schedule] : [],
    )
    assert.deepEqual(data.warnings, valid ? [] : [1])
  })
})

test.each([
  '@reboot',
  '@yearly',
  '@annually',
  '@monthly',
  '@weekly',
  '@daily',
  '@midnight',
  '@hourly',
])('%s を認識する', (schedule) => {
  const data = parse(`${schedule} date`)
  assert.deepEqual(data.jobs, [{ schedule, command: 'date', description: [] }])
  assert.deepEqual(data.warnings, [])
})
