import { scheduleFields, specialSchedules } from "./schedule";
import type { Crontab, Job, Section } from "./types";

const fieldLabels = ["分", "時", "日", "月", "曜日"];

function validField(value: string, index: number) {
  const [min, max, names] = scheduleFields[index];
  return value.split(",").every((part) => {
    const [range, step, ...extra] = part.split("/");
    if (extra.length || (step !== undefined && !/^\d+$/.test(step)))
      return false;
    if (step !== undefined && Number(step) === 0) return false;
    if (range === "*") return true;
    const ends = range.split("-");
    return (
      ends.length <= 2 &&
      ends.every((end) =>
        /^\d+$/.test(end)
          ? Number(end) >= min && Number(end) <= max
          : names?.split(" ").includes(end.toLowerCase()),
      )
    );
  });
}

function parseJob(
  line: string,
  system: boolean,
  description: string[],
): Job | string {
  const special = line.startsWith("@");
  const prefix = special
    ? /^(@\S+)(?:\s+(.+))?$/
    : /^((?:\S+\s+){4}\S+)(?:\s+(.+))?$/;
  const match = prefix.exec(line);
  if (!match) {
    if (!special && line.split(/\s+/).length < scheduleFields.length) {
      return "のスケジュールの項目が不足しています";
    }
    return "のジョブの形式が不正です";
  }
  const [, schedule, rest] = match;
  if (special) {
    if (!specialSchedules.has(schedule)) {
      return "の特殊スケジュールに対応していません";
    }
  } else {
    const invalidField = schedule
      .split(/\s+/)
      .findIndex((value, index) => !validField(value, index));
    if (invalidField !== -1)
      return `のスケジュールの「${fieldLabels[invalidField]}」が不正です`;
  }

  if (!rest)
    return system
      ? "にユーザー名とコマンドが必要です"
      : "にコマンドがありません";
  if (!system) return { schedule, command: rest, description };
  const parts = /^(\S+)\s+(.+)$/.exec(rest);
  if (!parts) return "にユーザー名とコマンドが必要です";
  return { schedule, user: parts[1], command: parts[2], description };
}

function looksLikeJob(content: string, system: boolean) {
  const tokens = content.split(/\s+/);
  const first = tokens[0];
  if (first.startsWith("@")) {
    const command = tokens[system ? 2 : 1] ?? "";
    return (
      specialSchedules.has(first) ||
      (/^@[\w-]+$/.test(first) && /^(?:\/|\.\.?\/|~\/)\S/.test(command))
    );
  }

  const fields = tokens.slice(0, scheduleFields.length);
  return (
    fields.length === scheduleFields.length &&
    fields.every((field, index) => {
      const names = scheduleFields[index][2]?.split(" ") ?? [];
      return field
        .split(/[-,/]/)
        .every(
          (part) =>
            /^(?:\d+|\*)$/.test(part) || names.includes(part.toLowerCase()),
        );
    })
  );
}

export function parse(text: string, system = false): Crontab {
  let section: Section = { variables: [], jobs: [], disabled: [] };
  const result: Crontab = { system, sections: [section], warnings: [] };
  let description: string[] = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    const variable = /^([a-zA-Z_]\w*)\s*=\s*(.*)$/.exec(line);
    if (line.startsWith("#")) {
      const content = line.slice(1).trim();
      const job = parseJob(content, system, description);
      if (typeof job === "string") {
        if (!looksLikeJob(content, system)) {
          description.push(content);
          continue;
        }
      } else {
        section.disabled.push(job);
      }
    } else if (variable) {
      if (section.jobs.length || section.disabled.length) {
        section = { variables: [], jobs: [], disabled: [] };
        result.sections.push(section);
      }
      section.variables.push([variable[1], variable[2]]);
    } else if (line) {
      const job = parseJob(line, system, description);
      if (typeof job === "string")
        result.warnings.push({ line: index + 1, reason: job });
      else section.jobs.push(job);
    }
    description = [];
  }
  return result;
}
