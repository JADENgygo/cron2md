export interface Job {
  description: string[];
  schedule: string;
  user?: string;
  command: string;
}

export interface Section {
  variables: [string, string][];
  jobs: Job[];
  disabled: Job[];
}

export interface Crontab {
  system: boolean;
  sections: Section[];
  warnings: { line: number; reason: string }[];
}
