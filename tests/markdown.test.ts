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

test('環境変数の適用範囲を水平線で区切り、ジョブ番号を引き継ぐ', () => {
  const md = markdown(
    parse('@daily before\nSHELL=/bin/sh\nMAILTO=team1\n@daily one\nMAILTO=team2\n@daily two'),
  )
  const sections = md.split('\n\n---\n\n')
  assert.equal(sections.length, 3)
  assert.doesNotMatch(sections[0], /環境変数/)
  assert.ok(sections[0].includes('| 1 |  | `@daily` | `before` |'))
  assert.match(sections[1], /^## 環境変数[\s\S]*SHELL[\s\S]*team1[\s\S]*## ジョブ一覧/)
  assert.ok(sections[1].includes('| 2 |  | `@daily` | `one` |'))
  assert.doesNotMatch(sections[2], /SHELL|team1/)
  assert.match(sections[2], /^## 環境変数[\s\S]*team2[\s\S]*## ジョブ一覧/)
  assert.ok(sections[2].includes('| 3 |  | `@daily` | `two` |'))
})

test('無効なジョブもグループごとに表示し、末尾の変数に空の表を付けない', () => {
  const md = markdown(
    parse('# @weekly root old\nA=1\n@daily root run\n# @daily root new\nA=2', true),
  )
  const sections = md.split('\n\n---\n\n')
  assert.equal(sections.length, 3)
  assert.ok(sections[0].includes('| 1 |  | `@weekly` | `root` | `old` |'))
  assert.ok(sections[1].includes('| 1 |  | `@daily` | `root` | `run` |'))
  assert.ok(sections[1].includes('| 2 |  | `@daily` | `root` | `new` |'))
  assert.ok(sections[2].endsWith('| A | `2` |\n'))
  assert.doesNotMatch(sections[2], /ジョブ/)
})
