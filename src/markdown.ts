import { describeSchedule } from "./schedule";
import { variableDefinition } from "./parser";
import type { Crontab, Job } from "./types";

const markdownPunctuation = /[!-/:-@[-\x60{-~]/g;

function code(value: string) {
  if (!value) return "";
  if (value.includes("\\|")) {
    const escaped = value.replace(
      markdownPunctuation,
      (char) => `&#${char.charCodeAt(0)};`,
    );
    return `<code>${escaped}</code>`;
  }
  const tick = String.fromCharCode(96);
  let width = 1;
  for (const run of value.matchAll(/\x60+/g))
    width = Math.max(width, run[0].length + 1);
  const fence = tick.repeat(width);
  const hasSurroundingSpaces =
    value.startsWith(" ") && value.endsWith(" ") && /[^ ]/.test(value);
  const pad =
    value.startsWith(tick) || value.endsWith(tick) || hasSurroundingSpaces
      ? " "
      : "";
  return fence + pad + value.replaceAll("|", "\\|") + pad + fence;
}

function escapeText(value: string) {
  return value.replace(markdownPunctuation, "\\$&");
}

interface MarkdownOptions {
  maskVariables?: boolean;
  activeOnly?: boolean;
  describe?: boolean;
  title?: string;
}

export function markdown(
  data: Crontab,
  {
    maskVariables,
    activeOnly,
    describe,
    title = "Crontab",
  }: MarkdownOptions = {},
) {
  const lines = [`# ${escapeText(title)}`, ""];
  const sections = activeOnly
    ? data.sections.filter(
        ({ variables, jobs }) => variables.length || jobs.length,
      )
    : data.sections;
  const grouped = sections.length > 1;
  const tableHeading = grouped ? "###" : "##";
  function row(cells: string[]) {
    lines.push(`| ${cells.join(" | ")} |`);
  }

  let activeNumber = 0;
  let disabledNumber = 0;
  function table(
    title: string,
    jobs: Job[],
    offset: number,
    heading = tableHeading,
  ) {
    lines.push(`${heading} ${title}`, "");
    const headers = ["No.", "説明", "スケジュール"];
    if (data.system) headers.push("ユーザー");
    headers.push("コマンド");
    row(headers);
    row(headers.map((_, i) => (i ? "---" : "---:")));
    jobs.forEach((job, i) => {
      const schedule = code(job.schedule);
      const description = describe ? describeSchedule(job.schedule) : undefined;
      const cells = [
        String(offset + i + 1),
        job.description.map(escapeText).join("<br>"),
        description ? `${schedule}<br>${description}` : schedule,
      ];
      if (data.system) cells.push(code(job.user ?? ""));
      row([...cells, code(job.command)]);
    });
    lines.push("");
  }

  for (const [index, { variables, jobs, disabled }] of sections.entries()) {
    if (grouped) lines.push(`## グループ ${index + 1}`, "");
    if (variables.length) {
      const definitions = variables.map((line) =>
        maskVariables ? line.replace(variableDefinition, "$1［非表示］") : line,
      );
      const content = definitions.join("\n");
      let width = 3;
      for (const run of content.matchAll(/`+/g))
        width = Math.max(width, run[0].length + 1);
      const fence = "`".repeat(width);
      lines.push(
        `${tableHeading} 環境変数`,
        "",
        `${fence}text`,
        content,
        fence,
        "",
      );
    }

    if (jobs.length || (!activeOnly && sections.length === 1)) {
      table("ジョブ一覧", jobs, activeNumber);
      activeNumber += jobs.length;
    }
    if (!activeOnly && disabled.length) {
      table("無効なジョブ", disabled, disabledNumber);
      disabledNumber += disabled.length;
    }
  }
  if (activeOnly && activeNumber === 0) table("ジョブ一覧", [], 0, "##");
  return lines.join("\n");
}
