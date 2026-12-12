import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'vitest'
import { parse } from '../src/parser'
import { markdown } from '../src/markdown'
test('Markdown の表とコード区間を保つ', () => {
  const md = markdown(parse('# <b>|\n@hourly echo `date` | cat'))
  assert.ok(md.includes('\\<b\\>\\|'))
  assert.ok(md.includes('``echo `date` \\| cat``'))
})

test('README の変換例と末尾の改行まで一致する', () => {
  const input = readFileSync('tests/fixtures/crontab.txt', 'utf8')
  const expected = readFileSync('tests/fixtures/expected.md.txt', 'utf8')
  assert.equal(markdown(parse(input)), expected)
})

test('複数行の説明、ユーザー列、無効なジョブを表示する', () => {
  const md = markdown(parse('# one\n# two\n@daily root date\n# @weekly root date', true))
  assert.match(md, /one<br>two[\s\S]*無効なジョブ/)
  assert.ok(md.includes('ユーザー'))
})
