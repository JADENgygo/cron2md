import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { afterEach, test } from "vitest";
import {
  closeSync,
  existsSync,
  linkSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directories: string[] = [];

function temporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), "cron2md-cli-"));
  directories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

const testDist = process.env.CRON2MD_TEST_DIST === "1";
const runBinDirectly = testDist && process.platform !== "win32";
const executable = runBinDirectly ? "./dist/index.js" : process.execPath;
const entryArgs = runBinDirectly
  ? []
  : testDist
    ? ["dist/index.js"]
    : ["--import", "tsx", "src/index.ts"];

function cli(input: string, ...args: string[]) {
  const result = spawnSync(executable, [...entryArgs, ...args], {
    input,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  return result;
}

const file = "tests/fixtures/crontab.txt";
const input = readFileSync(file, "utf8");
const expected = readFileSync("tests/fixtures/expected.md.txt", "utf8");

test("ファイル入力の結果を標準出力だけに書き出す", () => {
  const result = cli("", file);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, expected);
  assert.equal(result.stderr, "");
});

test("解析に失敗した行の理由だけを警告し、正常行の出力と終了コードを保つ", () => {
  const invalidLines = [
    "bad",
    "61 * * * * echo dummy-value",
    "@daily",
    "@unsupported echo dummy-value",
    "0 0 * * *",
  ];
  const result = cli([...invalidLines, input].join("\n"));
  assert.equal(result.status, 0);
  assert.equal(result.stdout, expected);
  assert.deepEqual(result.stderr.trimEnd().split(/\r?\n/), [
    "警告: 1 行目のスケジュールの項目が不足しています",
    "警告: 2 行目のスケジュールの「分」が不正です",
    "警告: 3 行目にコマンドがありません",
    "警告: 4 行目の特殊スケジュールに対応していません",
    "警告: 5 行目にコマンドがありません",
  ]);
});

test("標準入力の結果を標準出力だけに書き出す", () => {
  const result = cli(input);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, expected);
  assert.equal(result.stderr, "");
});

test("コマンド末尾のエスケープされた空白とタブを Markdown に保持する", () => {
  const result = cli("@daily echo x\\ \r\n# @hourly echo disabled\t\r\n");
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.ok(result.stdout.includes("`echo x\\ `"));
  assert.ok(result.stdout.includes("`echo disabled\t`"));
});

test("--strict は解析警告があると全件を表示し、Markdown を出力しない", () => {
  const sample = `61 * * * * echo skipped\n${input}\n@daily`;
  const plain = cli(sample);
  const strict = cli(sample, "--strict");

  assert.equal(plain.status, 0);
  assert.equal(plain.stdout, expected);
  assert.deepEqual(plain.stderr.trimEnd().split(/\r?\n/), [
    "警告: 1 行目のスケジュールの「分」が不正です",
    `警告: ${sample.split("\n").length} 行目にコマンドがありません`,
  ]);
  assert.equal(strict.status, 1);
  assert.equal(strict.stdout, "");
  assert.equal(strict.stderr, plain.stderr);
});

test("解析できないコメントアウト済みジョブは --strict でも警告にしない", () => {
  const sample =
    "# @unknown /scripts/old-job.sh\n# 61 2 * * * /scripts/old-job.sh\n@daily date";
  const result = cli(sample, "--strict");
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.doesNotMatch(result.stdout, /old|無効なジョブ/);
  assert.equal(result.stdout, cli("@daily date").stdout);
});

test("--strict は解析警告がなければ通常の Markdown を出力する", () => {
  const result = cli("", "--strict", file);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, expected);
  assert.equal(result.stderr, "");
});

test("--strict は定義の値を検証せず、--mask は引用符付きの名前でも値を伏せる", () => {
  const definitions = [
    ' \t"TOKEN" = "SampleUnclosed',
    "TOKEN=SampleAgain",
    "EMPTY=",
  ];
  const sample = [
    ...definitions,
    "-0~30 2 * * * echo active",
    "# -@daily echo hidden",
  ].join("\n");
  const plain = cli(sample, "--strict", "--describe");
  assert.equal(plain.status, 0);
  assert.equal(plain.stderr, "");
  assert.ok(plain.stdout.includes(definitions.join("\n")));
  assert.match(plain.stdout, /`-0~30 2 \* \* \*` \| `echo active`/);
  assert.doesNotMatch(plain.stdout, /`-0~30 2 \* \* \*`<br>/);
  const masked = cli(sample, "--strict", "--mask", "--active-only");
  assert.equal(masked.status, 0);
  assert.equal(masked.stderr, "");
  assert.doesNotMatch(masked.stdout, /SampleUnclosed|SampleAgain|echo hidden/);
  assert.ok(
    masked.stdout.includes(
      ' \t"TOKEN" = ［非表示］\nTOKEN=［非表示］\nEMPTY=［非表示］',
    ),
  );
});

test("--mask はすべての環境変数の値だけを伏せる", () => {
  const sample = [
    "DEMO_FIRST='SampleValueOne'",
    "# Run the active job",
    "@daily echo active",
    "# Run the disabled job",
    "# @hourly echo disabled",
    'DEMO_SECOND="SampleValueTwo"',
    'DEMO_EMPTY=""',
    "61 * * * * echo skipped",
    "@weekly echo next",
  ].join("\n");
  const masked = cli(sample, "--mask");
  const plain = cli(sample);

  assert.equal(masked.status, 0);
  assert.equal(plain.status, 0);
  assert.match(masked.stderr, /8 行目/);
  assert.equal(masked.stderr, plain.stderr);
  assert.doesNotMatch(masked.stderr, /SampleValueOne|SampleValueTwo/);
  assert.doesNotMatch(masked.stdout, /SampleValueOne|SampleValueTwo/);
  assert.match(masked.stdout, /Run the active job.*`echo active`/);
  assert.match(masked.stdout, /Run the disabled job.*`echo disabled`/);
  assert.equal(
    masked.stdout,
    plain.stdout
      .replaceAll("DEMO_FIRST='SampleValueOne'", "DEMO_FIRST=［非表示］")
      .replace('DEMO_SECOND="SampleValueTwo"', "DEMO_SECOND=［非表示］")
      .replace('DEMO_EMPTY=""', "DEMO_EMPTY=［非表示］"),
  );
});

test("--active-only は無効なジョブを省き、有効なジョブと環境変数の順序を保つ", () => {
  const sample = [
    "# @reboot echo hidden-before",
    "SHELL=/bin/sh",
    "MAILTO=first",
    "@daily echo first",
    "# @hourly echo hidden",
    "MAILTO=second",
    "@daily echo second",
  ].join("\n");
  const active = cli(sample, "--active-only");
  assert.equal(active.status, 0);
  assert.equal(active.stderr, "");
  assert.doesNotMatch(active.stdout, /無効なジョブ|echo hidden/);
  assert.deepEqual(active.stdout.match(/^## グループ \d+$/gm), [
    "## グループ 1",
    "## グループ 2",
  ]);
  assert.equal(active.stdout.match(/^SHELL=\/bin\/sh$/gm)?.length, 1);
  assert.match(
    active.stdout,
    /MAILTO=first[\s\S]*\| 1 \|.*`echo first`[\s\S]*MAILTO=second[\s\S]*\| 2 \|.*`echo second`/,
  );
  const plain = cli(sample);
  assert.equal(plain.status, 0);
  assert.match(
    plain.stdout,
    /無効なジョブ[\s\S]*`echo hidden-before`[\s\S]*`echo hidden`/,
  );
  const masked = cli(sample, "--active-only", "--mask");
  assert.equal(masked.status, 0);
  assert.equal(
    masked.stdout,
    active.stdout
      .replace(/MAILTO=(?:first|second)/g, "MAILTO=［非表示］")
      .replaceAll("SHELL=/bin/sh", "SHELL=［非表示］"),
  );
});

test("--strict は不正な範囲と単独値への刻み幅指定を失敗として扱う", () => {
  const sample = "50-10 * * * * date\n5/10 * * * * date\n0 9 * * FRI-SUN date";
  const plain = cli(sample);
  assert.equal(plain.status, 0);
  assert.doesNotMatch(plain.stdout, /50-10|5\/10/);
  assert.match(plain.stdout, /FRI-SUN/);
  assert.deepEqual(plain.stderr.trimEnd().split(/\r?\n/), [
    "警告: 1 行目のスケジュールの「分」が不正です",
    "警告: 2 行目のスケジュールの「分」が不正です",
  ]);
  const strict = cli(sample, "--strict");
  assert.equal(strict.status, 1);
  assert.equal(strict.stdout, "");
  assert.equal(strict.stderr, plain.stderr);
});

test("--describe は元の式を残して日本語の説明を添える", () => {
  const sample = [
    "0 9 * * MON-FRI date",
    "*/35 * * * * date",
    "0 9 1 * MON date",
    "0 9 * * FRI-SUN date",
    "# @daily date",
  ].join("\n");
  const plain = cli(sample);
  const described = cli(sample, "--describe");
  assert.equal(described.status, 0);
  assert.equal(described.stderr, "");
  assert.equal(
    described.stdout,
    plain.stdout
      .replace("`0 9 * * MON-FRI`", "`0 9 * * MON-FRI`<br>月曜から金曜の 09:00")
      .replace("`*/35 * * * *`", "`*/35 * * * *`<br>毎時00分と35分")
      .replace(
        "`0 9 1 * MON`",
        "`0 9 1 * MON`<br>毎月1日、または毎週月曜の 09:00",
      )
      .replace("`0 9 * * FRI-SUN`", "`0 9 * * FRI-SUN`")
      .replace("`@daily`", "`@daily`<br>毎日 00:00"),
  );
  assert.doesNotMatch(
    cli(sample, "--describe", "--active-only").stdout,
    /無効なジョブ|@daily/,
  );
});

test("--active-only は有効なジョブが0件なら空のジョブ一覧を表示する", () => {
  const active = cli("# @daily echo hidden", "--active-only");
  assert.equal(active.status, 0);
  assert.equal(active.stderr, "");
  assert.equal(active.stdout, cli("").stdout);
});

test("空入力では空のジョブ一覧を出力する", () => {
  const result = cli("");
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.equal(
    result.stdout,
    "# Crontab\n\n## ジョブ一覧\n\n| No. | 説明 | スケジュール | コマンド |\n| ---: | --- | --- | --- |\n",
  );
});

test.each([
  {
    name: "存在しないファイル",
    args: ["missing-file.cron"],
    message: /ENOENT/,
  },
  { name: "不明なオプション", args: ["--unknown"], message: /--unknown/ },
  { name: "引数過多", args: [file, file], message: /Usage:/ },
])("$name の場合は標準エラーだけに出力する", ({ args, message }) => {
  const result = cli("", ...args);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, message);
});

test.each([
  ["  本番サーバーの定期処理  ", "# 本番サーバーの定期処理"],
  ["**本番** [確認] # <tag>", "# \\*\\*本番\\*\\* \\[確認\\] \\# \\<tag\\>"],
  ["https://example.com", "# https\\:\\/\\/example\\.com"],
])("--title %s は先頭見出しだけを変更する", (title, heading) => {
  const result = cli(input, "--title", title);
  assert.equal(result.status, 0);
  assert.equal(
    result.stdout,
    expected.replace(/^# Crontab/, () => heading),
  );
  assert.equal(result.stderr, "");
});

test.each(["", "   ", "1行目\n2行目", "1行目\r2行目", "1行目\u20282行目"])(
  "--title は空の値や改行を含む値を拒否する: %j",
  (title) => {
    const result = cli(input, "--title", title);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr.trim(),
      "--title に空の値、空白だけの値、改行は指定できません",
    );
  },
);

test("ヘルプを表示する", () => {
  const result = cli("", "--help");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /--system/);
  assert.match(result.stdout, /--mask\s+環境変数の値だけ/);
  assert.match(result.stdout, /--active-only\s+無効なジョブ/);
  assert.match(result.stdout, /--describe\s+スケジュール/);
  assert.match(result.stdout, /--strict\s+解析警告/);
  assert.match(result.stdout, /--title TEXT\s+Markdown の先頭見出し/);
  assert.match(result.stdout, /--output FILE\s+変換成功後/);
  assert.equal(result.stderr, "");
});

test.each([false, true])(
  "--output は既存ファイルの有無 %s で保存する",
  (existing) => {
    const directory = temporaryDirectory();
    const output = join(directory, "crontab.md");
    if (existing) writeFileSync(output, "previous");
    const result = cli("", "--output", output, file);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    assert.equal(readFileSync(output, "utf8"), expected);
    assert.deepEqual(readdirSync(directory), ["crontab.md"]);
  },
);

test("--output は標準入力と既存の表示オプションを扱う", () => {
  const output = join(temporaryDirectory(), "crontab.md");
  const options = ["--mask", "--describe", "--active-only", "--title", "一覧"];
  const result = cli(input, ...options, "--strict", "--output", output, "-");
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
  assert.equal(readFileSync(output, "utf8"), cli(input, ...options).stdout);
});

test.each([false, true])(
  "--output は失敗時に既存ファイルの有無 %s を保つ",
  (existing) => {
    const directory = temporaryDirectory();
    const output = join(directory, "crontab.md");
    if (existing) writeFileSync(output, "previous");
    const failures = [
      cli("bad", "--strict", "--output", output),
      cli("", "--output", output, join(directory, "missing.cron")),
      cli(input, "--title", "", "--output", output),
    ];
    for (const result of failures) {
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.notEqual(result.stderr, "");
    }
    assert.equal(existsSync(output), existing);
    if (existing) assert.equal(readFileSync(output, "utf8"), "previous");
    assert.deepEqual(readdirSync(directory), existing ? ["crontab.md"] : []);
  },
);

test("--output は strict 未指定なら警告があっても正常な行を保存する", () => {
  const output = join(temporaryDirectory(), "crontab.md");
  const result = cli(`bad\n${input}`, "--output", output);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /1 行目/);
  assert.equal(readFileSync(output, "utf8"), expected);
});

test("--output - は標準出力に書き出す", () => {
  const result = cli(input, "--output", "-");
  assert.equal(result.status, 0);
  assert.equal(result.stdout, expected);
  assert.equal(result.stderr, "");
});

test("--output は空入力も正常な一覧として保存する", () => {
  const output = join(temporaryDirectory(), "crontab.md");
  writeFileSync(output, "previous");
  const result = cli("", "--strict", "--output", output);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "");
  assert.equal(readFileSync(output, "utf8"), cli("").stdout);
});

test.each(["", "   "])("--output %j を拒否する", (output) => {
  const result = cli(input, "--output", output);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /--output に空の値や空白だけの値/);
});

test("--output の保存先引数は必須とする", () => {
  const result = cli(input, "--output");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /--output/);
});

test.each(["same", "hardlink", "symlink", "dangling"])(
  "--output は入力の破壊やリンクの置き換えを拒否する: %s",
  (kind) => {
    const directory = temporaryDirectory();
    const source = join(directory, "source.cron");
    const output = kind === "same" ? source : join(directory, "output.md");
    writeFileSync(source, input);
    if (kind === "hardlink") linkSync(source, output);
    if (kind === "symlink") symlinkSync(source, output);
    if (kind === "dangling") symlinkSync(join(directory, "missing"), output);
    const result = cli("", "--output", output, source);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /同じファイル|通常のファイル/);
    assert.equal(readFileSync(source, "utf8"), input);
  },
);

test("--output は標準入力の実体と同じファイルへの保存を拒否する", () => {
  const source = join(temporaryDirectory(), "source.cron");
  writeFileSync(source, input);
  const descriptor = openSync(source, "r");
  try {
    const result = spawnSync(executable, [...entryArgs, "--output", source], {
      stdio: [descriptor, "pipe", "pipe"],
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /同じファイル/);
    assert.equal(readFileSync(source, "utf8"), input);
  } finally {
    closeSync(descriptor);
  }
});

test.each(["directory", "missing-parent"])(
  "--output の不正な保存先を拒否する: %s",
  (kind) => {
    const directory = temporaryDirectory();
    const output =
      kind === "directory" ? directory : join(directory, "missing", "out.md");
    const result = cli(input, "--output", output);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.notEqual(result.stderr, "");
    assert.deepEqual(readdirSync(directory), []);
  },
);
