export interface Job {
  description: string[]
  schedule: string
  user?: string
  command: string
}

export interface Crontab {
  system: boolean
  variables: [string, string][]
  jobs: Job[]
  disabled: Job[]
  warnings: number[]
}
