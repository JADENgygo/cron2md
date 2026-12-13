import { expandField, scheduleFields, specialSchedules } from "./schedule";
import type { Crontab, Job, Section } from "./types";

const fieldLabels = ["分", "時", "日", "月", "曜日"];

export const variableDefinition =
  /^([ \t]*(?:[^ \t='"#]+|"[^"=]+"|'[^'=]+')[ \t]*=[ \t]*)(.*)$/s;

function parseJob(
  line: string,
  system: boolean,
  description: string[],
): Job | string {
  const suppressLog = line.startsWith("-");
  if (suppressLog) line = line.slice(1);
  const special = line.startsWith("@");
  const prefix = special
    ? /^(@[^ \t]+)(?:[ \t]+(.+))?$/s
    : /^((?:[^ \t]+[ \t]+){4}[^ \t]+)(?:[ \t]+(.+))?$/s;
  const match = prefix.exec(line);
  if (!match) {
    if (!special && line.split(/[ \t]+/).length < scheduleFields.length) {
      return "のスケジュールの項目が不足しています";
    }
    return "のジョブの形式が不正です";
  }
  const [, expression, rest] = match;
  const schedule = (suppressLog ? "-" : "") + expression;
  if (special) {
    if (!specialSchedules.has(expression)) {
      return "の特殊スケジュールに対応していません";
    }
  } else {
    const invalidField = expression
      .split(/[ \t]+/)
      .findIndex((value, index) => expandField(value, index) === undefined);
    if (invalidField !== -1)
      return `のスケジュールの「${fieldLabels[invalidField]}」が不正です`;
  }

  if (!rest)
    return system
      ? "にユーザー名とコマンドが必要です"
      : "にコマンドがありません";
  if (!system) return { schedule, command: rest, description };
  const parts = /^([^ \t]+)[ \t]+(.+)$/s.exec(rest);
  if (!parts) return "にユーザー名とコマンドが必要です";
  return { schedule, user: parts[1], command: parts[2], description };
}

function looksLikeJob(content: string, system: boolean) {
  const tokens = content.replace(/^-/, "").split(/[ \t]+/);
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
        .split(/[-,/~]/)
        .every(
          (part) =>
            /^(?:\d+|\*)$/.test(part) ||
            names.includes(part.toLowerCase()) ||
            (part === "" && field.includes("~")),
        );
    })
  );
}

export function parse(text: string, system = false): Crontab {
  let section: Section = { variables: [], jobs: [], disabled: [] };
  const result: Crontab = { system, sections: [section], warnings: [] };
  let description: string[] = [];
  for (const [index, raw] of text.split(/\r\n?|\n/).entries()) {
    const trimmedEnd = raw.replace(/[ \t]+$/, "");
    const line = trimmedEnd.replace(/^[ \t]+/, "");
    const trailingWhitespace = raw.slice(trimmedEnd.length);
    const variable = variableDefinition.test(raw);
    if (line.startsWith("#")) {
      const content = line.slice(1).replace(/^[ \t]+/, "");
      const job = parseJob(content, system, description);
      if (typeof job === "string") {
        if (!looksLikeJob(content, system)) {
          description.push(content);
          continue;
        }
      } else {
        section.disabled.push({
          ...job,
          command: job.command + trailingWhitespace,
        });
      }
    } else if (variable) {
      if (section.jobs.length || section.disabled.length) {
        section = { variables: [], jobs: [], disabled: [] };
        result.sections.push(section);
      }
      section.variables.push(raw);
    } else if (line) {
      const job = parseJob(line, system, description);
      if (typeof job === "string")
        result.warnings.push({ line: index + 1, reason: job });
      else
        section.jobs.push({
          ...job,
          command: job.command + trailingWhitespace,
        });
    }
    description = [];
  }
  return result;
}
