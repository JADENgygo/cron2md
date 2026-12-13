import assert from "node:assert/strict";
import { test } from "vitest";
import { parse } from "../src/parser";

test.each([
  '"hello world"',
  "' hello\tworld '",
  '""',
  "''",
  "/bin/sh",
  "'\"x\"'",
  '"can\'t"',
  'a"b',
  '"x',
  '"a"b"',
])("環境変数の値 %s を解析する", (input) => {
  const data = parse(`VAR = ${input}`);
  assert.deepEqual(data.sections[0].variables, [`VAR = ${input}`]);
});

test("環境変数、連続コメント、タブ、無効行", () => {
  const data = parse(
    "SHELL = /bin/sh\r\n# one\n# two\n*/5\t0,3 1-5 JAN MON-FRI echo  hi # ok\n# @daily date",
  );
  assert.deepEqual(data.sections[0].variables, ["SHELL = /bin/sh"]);
  assert.deepEqual(data.sections[0].jobs[0].description, ["one", "two"]);
  assert.equal(data.sections[0].jobs[0].command, "echo  hi # ok");
  assert.equal(data.sections[0].disabled[0].command, "date");
});

test("行頭のインデントと欄の区切りを読み飛ばし、コマンドの末尾を保持する", () => {
  const command = "echo x\\ ";
  const data = parse(
    [` \t@daily\t${command}`, " 0 0 * * * \techo x \t", "@hourly date"].join(
      "\r\n",
    ),
  );
  assert.deepEqual(data.warnings, []);
  assert.deepEqual(
    data.sections[0].jobs.map((job) => job.command),
    [command, "echo x \t", "date"],
  );
});

test("システム形式の有効なジョブと無効なジョブでコマンドの末尾を保持する", () => {
  const data = parse(
    "\t@daily\troot \techo active \t\r\n # \t0 0 * * * nobody\techo disabled\t \r\n",
    true,
  );
  const { jobs, disabled } = data.sections[0];
  assert.deepEqual(data.warnings, []);
  assert.deepEqual(jobs, [
    {
      schedule: "@daily",
      user: "root",
      command: "echo active \t",
      description: [],
    },
  ]);
  assert.deepEqual(disabled, [
    {
      schedule: "0 0 * * *",
      user: "nobody",
      command: "echo disabled\t ",
      description: [],
    },
  ]);
});

test.each([
  [false, "@daily", "0 0 * * *", "にコマンドがありません"],
  [true, "@daily root", "0 0 * * * root", "にユーザー名とコマンドが必要です"],
])(
  "コマンド欄が空白だけの場合も欠落として扱う（システム形式 %s）",
  (system, special, standard, reason) => {
    const data = parse(` \t\r\n${special} \t\r\n${standard}\t \r\n`, system);
    assert.deepEqual(data.sections[0].jobs, []);
    assert.deepEqual(data.warnings, [
      { line: 2, reason },
      { line: 3, reason },
    ]);
  },
);

test.each([
  "# @unknown /scripts/old-job.sh",
  "# @unknown ./old-job.sh",
  "# @daily",
  "# 61 2 * * MON-FRI /scripts/old-job.sh",
  "# */0 2 * JAN MON /scripts/old-job.sh",
])("解析できないジョブ形式のコメントを区切りとして扱う: %s", (comment) => {
  const data = parse(`# 前の説明\n${comment}\n# 次の説明\n@daily date`);
  assert.deepEqual(data.sections[0].jobs[0].description, ["次の説明"]);
  assert.deepEqual(data.sections[0].disabled, []);
  assert.deepEqual(data.warnings, []);
});

test("通常のコメントと有効な書式の無効ジョブを引き続き読み取る", () => {
  const data = parse(
    "# @team review requested\n# @unknown echo hi\n# 予定を毎日確認する\n@daily date\n# 古い処理\n# @hourly date",
  );
  assert.deepEqual(data.sections[0].jobs[0].description, [
    "@team review requested",
    "@unknown echo hi",
    "予定を毎日確認する",
  ]);
  assert.deepEqual(data.sections[0].disabled, [
    { schedule: "@hourly", command: "date", description: ["古い処理"] },
  ]);
});

test("システム形式ではユーザー名の後のパスを判定に使う", () => {
  const data = parse(
    "# @unknown root /scripts/old-job.sh\n@daily root date",
    true,
  );
  assert.deepEqual(data.sections[0].jobs[0].description, []);
  assert.deepEqual(data.warnings, []);
});

test("システム形式のユーザー列と不正行", () => {
  const data = parse(
    "@reboot root echo ok\n60 * * * * root date\n@weekly root\n0 0 * * * nobody date",
    true,
  );
  assert.deepEqual(data.warnings, [
    { line: 2, reason: "のスケジュールの「分」が不正です" },
    { line: 3, reason: "にユーザー名とコマンドが必要です" },
  ]);
  assert.deepEqual(
    data.sections[0].jobs.map((j) => j.user),
    ["root", "nobody"],
  );
});

test.each([
  ["50-10 * * * *", "分"],
  ["5/10 * * * *", "分"],
  ["5,50-10/2 * * * *", "分"],
  ["0 9 * DEC-JAN *", "月"],
  ["0 9 * * FRI-MON", "曜日"],
  ["0 9 * * MON/2", "曜日"],
])("%s は不正な欄を警告し、後続のジョブを読み取る", (schedule, field) => {
  const data = parse(`${schedule} date\n@daily date`);
  assert.deepEqual(data.warnings, [
    { line: 1, reason: `のスケジュールの「${field}」が不正です` },
  ]);
  assert.deepEqual(
    data.sections[0].jobs.map((job) => job.schedule),
    ["@daily"],
  );
});

test.each([
  "*/10 * * * *",
  "5-55/10 * * * *",
  "5,10-30/5 * * JAN-MAR MON-FRI",
  "0 9 * * Fri-Sun",
  "0 9 * * 5-0/2",
])("%s は正常な範囲と刻み幅として扱う", (schedule) => {
  const data = parse(`${schedule} date`);
  assert.deepEqual(data.warnings, []);
  assert.equal(data.sections[0].jobs[0]?.schedule, schedule);
});

test("空入力はジョブも警告も返さない", () => {
  assert.deepEqual(parse(""), {
    system: false,
    sections: [{ variables: [], jobs: [], disabled: [] }],
    warnings: [],
  });
});

test("定義を引用符や名前の正誤で検証せず、空白と重複を保持する", () => {
  const definitions = [
    ' \t"NAME" = "unterminated \t',
    "NAME=",
    "NAME=x",
    "other-name='x'",
    "'two words'=value",
  ];
  const data = parse([...definitions, "0 0 * * * env NAME=x run"].join("\r\n"));
  assert.deepEqual(data.warnings, []);
  assert.deepEqual(data.sections[0].variables, definitions);
  assert.equal(data.sections[0].jobs[0].command, "env NAME=x run");
});

test.each([
  "0~30 2 * * *",
  "~ 2 * * *",
  "~30 2 * * *",
  "30~ 2 * * *",
  "5,10~20 2 * JAN~MAR MON~FRI",
])("%s のランダム指定を原文で保持する", (schedule) => {
  const data = parse(`${schedule} run\n# ${schedule} old`);
  assert.deepEqual(data.warnings, []);
  assert.equal(data.sections[0].jobs[0].schedule, schedule);
  assert.equal(data.sections[0].disabled[0].schedule, schedule);
});

test.each([
  "30~10 2 * * *",
  "0~60 2 * * *",
  "0~~30 2 * * *",
  "0~30/2 2 * * *",
  "0~x 2 * * *",
])("%s の不正なランダム指定を警告する", (schedule) => {
  assert.equal(parse(`${schedule} run`).warnings.length, 1);
});

test.each([false, true])(
  "ログ抑制指定を有効・無効ジョブで保持する（システム形式 %s）",
  (system) => {
    const user = system ? "root " : "";
    const data = parse(`-0 2 * * * ${user}run\n# -@daily ${user}old`, system);
    assert.deepEqual(data.warnings, []);
    assert.equal(data.sections[0].jobs[0].schedule, "-0 2 * * *");
    assert.equal(data.sections[0].jobs[0].command, "run");
    assert.equal(data.sections[0].disabled[0].schedule, "-@daily");
  },
);

test("コマンド内の Unicode 空白と単独 CR の行区切りを保持する", () => {
  const data = parse("@daily \u00a0tool\u2028arg\r@hourly date\r");
  assert.deepEqual(data.warnings, []);
  assert.deepEqual(
    data.sections[0].jobs.map((job) => job.command),
    ["\u00a0tool\u2028arg", "date"],
  );
});

const fields = [
  { name: "分", min: 0, max: 59 },
  { name: "時", min: 0, max: 23 },
  { name: "日", min: 1, max: 31 },
  { name: "月", min: 1, max: 12 },
  { name: "曜日", min: 0, max: 7 },
];

fields.forEach(({ name, min, max }, index) => {
  test.each([min, max, min - 1, max + 1])(`${name} が %i の場合`, (value) => {
    const parts = ["*", "*", "*", "*", "*"];
    parts[index] = String(value);
    const schedule = parts.join(" ");
    const data = parse(`${schedule} date`);
    const valid =
      value === min || value === max || (index === 0 && value === -1);
    assert.deepEqual(
      data.sections[0].jobs.map((job) => job.schedule),
      valid ? [schedule] : [],
    );
    assert.deepEqual(
      data.warnings,
      valid
        ? []
        : [{ line: 1, reason: `のスケジュールの「${name}」が不正です` }],
    );
  });
});

test.each([
  "@reboot",
  "@yearly",
  "@annually",
  "@monthly",
  "@weekly",
  "@daily",
  "@midnight",
  "@hourly",
])("%s を認識する", (schedule) => {
  const data = parse(`${schedule} date`);
  assert.deepEqual(data.sections[0].jobs, [
    { schedule, command: "date", description: [] },
  ]);
  assert.deepEqual(data.warnings, []);
});

test("初回定義前のジョブと連続する変数、再定義を順に保持する", () => {
  const data = parse(
    "@daily before\nSHELL=/bin/sh\nMAILTO=team1\n@daily one\nMAILTO=team2\n@daily two",
  );
  assert.deepEqual(
    data.sections.map((s) => s.variables),
    [[], ["SHELL=/bin/sh", "MAILTO=team1"], ["MAILTO=team2"]],
  );
  assert.deepEqual(
    data.sections.map((s) => s.jobs.map((j) => j.command)),
    [["before"], ["one"], ["two"]],
  );
});
