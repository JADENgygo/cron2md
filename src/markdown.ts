import type { Crontab, Job } from './types'

function code(value: string) {
  if (!value) return ''
  const tick = String.fromCharCode(96)
  let width = 1
  for (const run of value.matchAll(/\x60+/g)) width = Math.max(width, run[0].length + 1)
  const fence = tick.repeat(width)
  const pad = value.startsWith(tick) || value.endsWith(tick) ? ' ' : ''
  return fence + pad + value.replaceAll('|', '\\|') + pad + fence
}

function escapeText(value: string) {
  return value.replace(/[!-/:-@[-`{-~]/g, '\\$&')
}

export function markdown(data: Crontab) {
  const lines = ['# Crontab', '']
  function row(cells: string[]) {
    lines.push(`| ${cells.join(' | ')} |`)
  }

  if (data.variables.length) {
    lines.push('## 環境変数', '', '| 変数名 | 値 |', '| --- | --- |')
    for (const [name, value] of data.variables) row([name, code(value)])
    lines.push('')
  }

  function table(title: string, jobs: Job[]) {
    lines.push(`## ${title}`, '')
    const headers = ['No.', '説明', 'スケジュール']
    if (data.system) headers.push('ユーザー')
    headers.push('コマンド')
    row(headers)
    row(headers.map((_, i) => (i ? '---' : '---:')))
    jobs.forEach((job, i) => {
      const cells = [
        String(i + 1),
        job.description.map(escapeText).join('<br>'),
        code(job.schedule),
      ]
      if (data.system) cells.push(code(job.user ?? ''))
      row([...cells, code(job.command)])
    })
    lines.push('')
  }

  table('ジョブ一覧', data.jobs)
  if (data.disabled.length) table('無効なジョブ', data.disabled)
  return lines.join('\n')
}
