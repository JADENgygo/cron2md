#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { parse } from './parser'
import { markdown } from './markdown'

const help = [
  'Usage: cron2md [--system] [--mask] [--active-only] [--describe] [FILE|-]',
  '  FILE      ファイル省略時または - で標準入力を読み込みます',
  '  --system  ユーザー名を含むシステム crontab を読み込みます',
  '  --mask    環境変数の値だけを［非表示］に置き換えます',
  '  --active-only  無効なジョブの表を省略します',
  '  --describe     スケジュールに日本語の説明を添えます',
  '  -h, --help  ヘルプを表示します',
].join('\n')

function main() {
  const { values, positionals } = parseArgs({
    options: {
      system: { type: 'boolean' },
      mask: { type: 'boolean' },
      'active-only': { type: 'boolean' },
      describe: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: true,
  })
  if (values.help) return console.log(help)
  if (positionals.length > 1) throw new Error(help)
  const [file = '-'] = positionals
  const data = parse(readFileSync(file === '-' ? 0 : file, 'utf8'), values.system)
  for (const { line, reason } of data.warnings) console.error(`警告: ${line} 行目${reason}`)
  process.stdout.write(
    markdown(data, {
      maskVariables: values.mask,
      activeOnly: values['active-only'],
      describe: values.describe,
    }),
  )
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
