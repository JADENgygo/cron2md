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

export function markdown(data: Crontab, maskVariables = false) {
  const lines = ['# Crontab', '']
  const grouped = data.sections.length > 1
  const tableHeading = grouped ? '###' : '##'
  function row(cells: string[]) {
    lines.push(`| ${cells.join(' | ')} |`)
  }

  let activeNumber = 0
  let disabledNumber = 0
  function table(title: string, jobs: Job[], offset: number) {
    lines.push(`${tableHeading} ${title}`, '')
    const headers = ['No.', '説明', 'スケジュール']
    if (data.system) headers.push('ユーザー')
    headers.push('コマンド')
    row(headers)
    row(headers.map((_, i) => (i ? '---' : '---:')))
    jobs.forEach((job, i) => {
      const cells = [
        String(offset + i + 1),
        job.description.map(escapeText).join('<br>'),
        code(job.schedule),
      ]
      if (data.system) cells.push(code(job.user ?? ''))
      row([...cells, code(job.command)])
    })
    lines.push('')
  }

  for (const [index, { variables, jobs, disabled }] of data.sections.entries()) {
    if (grouped) lines.push(`## グループ ${index + 1}`, '')
    if (variables.length) {
      lines.push(`${tableHeading} 環境変数`, '', '| 変数名 | 値 |', '| --- | --- |')
      for (const [name, value] of variables) {
        row([code(name), code(maskVariables ? '［非表示］' : value)])
      }
      lines.push('')
    }

    if (jobs.length || data.sections.length === 1) {
      table('ジョブ一覧', jobs, activeNumber)
      activeNumber += jobs.length
    }
    if (disabled.length) {
      table('無効なジョブ', disabled, disabledNumber)
      disabledNumber += disabled.length
    }
  }
  return lines.join('\n')
}
