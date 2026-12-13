#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parse } from "./parser";
import { markdown } from "./markdown";
import { writeOutput } from "./output";

const help = [
  "Usage: cron2md [--system] [--mask] [--active-only] [--describe] [--strict] [--title TEXT] [--output FILE] [FILE|-]",
  "  FILE      ファイル省略時または - で標準入力を読み込みます",
  "  --system  ユーザー名を含むシステム crontab を読み込みます",
  "  --mask    環境変数の値だけを［非表示］に置き換えます",
  "  --active-only  無効なジョブの表を省略します",
  "  --describe     スケジュールに日本語の説明を添えます",
  "  --strict       解析警告があれば Markdown を出力せず終了コード 1 を返します",
  "  --title TEXT   Markdown の先頭見出しを指定します（空白だけの値や改行は不可）",
  "  --output FILE  変換成功後にファイルを更新します（- は標準出力）",
  "  -h, --help  ヘルプを表示します",
].join("\n");

function main() {
  const { values, positionals } = parseArgs({
    options: {
      system: { type: "boolean" },
      mask: { type: "boolean" },
      "active-only": { type: "boolean" },
      describe: { type: "boolean" },
      strict: { type: "boolean" },
      title: { type: "string" },
      output: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
    allowPositionals: true,
  });
  if (values.help) return console.log(help);
  if (positionals.length > 1) throw new Error(help);
  if (values.output !== undefined && !values.output.trim()) {
    throw new Error("--output に空の値や空白だけの値は指定できません");
  }
  const title = values.title?.trim();
  if (
    values.title !== undefined &&
    (!title || /[\r\n\u2028\u2029]/.test(values.title))
  ) {
    throw new Error("--title に空の値、空白だけの値、改行は指定できません");
  }
  const [file = "-"] = positionals;
  const data = parse(
    readFileSync(file === "-" ? 0 : file, "utf8"),
    values.system,
  );
  for (const { line, reason } of data.warnings)
    console.error(`警告: ${line} 行目${reason}`);
  if (values.strict && data.warnings.length) {
    process.exitCode = 1;
    return;
  }
  const result = markdown(data, {
    maskVariables: values.mask,
    activeOnly: values["active-only"],
    describe: values.describe,
    title,
  });
  if (values.output !== undefined && values.output !== "-") {
    writeOutput(values.output, result, file);
  } else {
    process.stdout.write(result);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
