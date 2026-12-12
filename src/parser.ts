import type { Crontab, Job, Section } from './types'

const fields: [number, number, string?][] = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12, 'jan feb mar apr may jun jul aug sep oct nov dec'],
  [0, 7, 'sun mon tue wed thu fri sat'],
]

function validField(value: string, index: number) {
  const [min, max, names] = fields[index]
  return value.split(',').every((part) => {
    const [range, step, ...extra] = part.split('/')
    if (extra.length || (step !== undefined && !/^\d+$/.test(step))) return false
    if (step !== undefined && Number(step) === 0) return false
    if (range === '*') return true
    const ends = range.split('-')
    return (
      ends.length <= 2 &&
      ends.every((end) =>
        /^\d+$/.test(end)
          ? Number(end) >= min && Number(end) <= max
          : names?.split(' ').includes(end.toLowerCase()),
      )
    )
  })
}

function parseJob(line: string, system: boolean, description: string[]): Job | undefined {
  const prefix = line.startsWith('@') ? /^(@\S+)\s+(.+)$/ : /^((?:\S+\s+){4}\S+)\s+(.+)$/
  const match = prefix.exec(line)
  if (!match) return
  const [, schedule, rest] = match
  if (schedule.startsWith('@')) {
    if (!/^@(reboot|yearly|annually|monthly|weekly|daily|midnight|hourly)$/.test(schedule)) return
  } else if (!schedule.split(/\s+/).every(validField)) return

  if (!system) return { schedule, command: rest, description }
  const parts = /^(\S+)\s+(.+)$/.exec(rest)
  if (parts) return { schedule, user: parts[1], command: parts[2], description }
}

export function parse(text: string, system = false): Crontab {
  let section: Section = { variables: [], jobs: [], disabled: [] }
  const result: Crontab = { system, sections: [section], warnings: [] }
  let description: string[] = []
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim()
    const variable = /^([a-zA-Z_]\w*)\s*=\s*(.*)$/.exec(line)
    if (line.startsWith('#')) {
      const content = line.slice(1).trim()
      const job = parseJob(content, system, description)
      if (!job) {
        description.push(content)
        continue
      }
      section.disabled.push(job)
    } else if (variable) {
      if (section.jobs.length || section.disabled.length) {
        section = { variables: [], jobs: [], disabled: [] }
        result.sections.push(section)
      }
      section.variables.push([variable[1], variable[2]])
    } else if (line) {
      const job = parseJob(line, system, description)
      if (job) section.jobs.push(job)
      else result.warnings.push(index + 1)
    }
    description = []
  }
  return result
}
