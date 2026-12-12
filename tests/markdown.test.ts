import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse as parseGfm } from "@textlint/markdown-to-ast";
import { test } from "vitest";
import { parse } from "../src/parser";
import { markdown } from "../src/markdown";
test("Markdown の表とコード区間を保つ", () => {
  const md = markdown(parse("# <b>|\n@hourly echo `date` | cat"));
  assert.ok(md.includes("\\<b\\>\\|"));
  assert.ok(md.includes("``echo `date` \\| cat``"));
});

test.each([0, 1, 2, 3, 4])(
  "パイプ直前のバックスラッシュが %i 本でもコードを1セルに表示する",
  (backslashes) => {
    const value = `demo ${"\\".repeat(backslashes)}| \`echo & <text>\``;
    const input = `DEMO=${value}\n@daily printf ${value}\n# @hourly printf ${value}`;
    const result = parseGfm(markdown(parse(input)));
    const tables = result.children.filter((node) => node.type === "Table");
    assert.equal(tables.length, 3);

    const expected = [value, `printf ${value}`, `printf ${value}`];
    for (const [index, table] of tables.entries()) {
      assert.equal(table.children.length, 2);
      const row = table.children[1];
      assert.equal(row.children.length, index === 0 ? 2 : 4);
      const cell = row.children.at(-1);
      assert.ok(cell);
      if (backslashes === 0) {
        assert.deepEqual(
          cell.children.map((node) => [
            node.type,
            "value" in node && node.value,
          ]),
          [["Code", expected[index]]],
        );
      } else {
        assert.deepEqual(
          cell.children.map((node) => [
            node.type,
            "value" in node && node.value,
          ]),
          [
            ["Html", "<code>"],
            ["Str", expected[index]],
            ["Html", "</code>"],
          ],
        );
      }
    }
  },
);

test("通常名とアンダースコア付きの環境変数名をコード表示する", () => {
  const md = markdown(parse("SHELL=/bin/sh\n__ENV__=demo"));
  assert.ok(md.includes("| `SHELL` | `/bin/sh` |\n"));
  assert.ok(md.includes("| `__ENV__` | `demo` |\n"));
});

test("README の変換例と末尾の改行まで一致する", () => {
  const input = readFileSync("tests/fixtures/crontab.txt", "utf8");
  const expected = readFileSync("tests/fixtures/expected.md.txt", "utf8");
  assert.equal(markdown(parse(input)), expected);
});

test("複数行の説明、ユーザー列、無効なジョブを表示する", () => {
  const md = markdown(
    parse("# one\n# two\n@daily root date\n# @weekly root date", true),
  );
  assert.match(md, /one<br>two[\s\S]*無効なジョブ/);
  assert.ok(md.includes("ユーザー"));
});

test("環境変数の適用範囲を見出しで区切り、ジョブ番号を引き継ぐ", () => {
  const md = markdown(
    parse(
      "@daily before\nSHELL=/bin/sh\nMAILTO=team1\n@daily one\nMAILTO=team2\n@daily two",
    ),
  );
  const sections = md
    .slice("# Crontab\n\n".length)
    .split(/\n\n(?=## グループ )/);
  assert.equal(sections.length, 3);
  assert.doesNotMatch(md, /^---$/m);
  assert.match(sections[0], /^## グループ 1\n\n### ジョブ一覧\n/);
  assert.doesNotMatch(sections[0], /環境変数/);
  assert.ok(sections[0].includes("| 1 |  | `@daily` | `before` |"));
  assert.match(
    sections[1],
    /^## グループ 2\n\n### 環境変数[\s\S]*SHELL[\s\S]*team1[\s\S]*\n### ジョブ一覧/,
  );
  assert.ok(sections[1].includes("| 2 |  | `@daily` | `one` |"));
  assert.doesNotMatch(sections[2], /team1|設定元/);
  assert.match(
    sections[2],
    /^## グループ 3\n\n### 環境変数\n\n\| 変数名 \| 値 \|\n\| --- \| --- \|\n\| `SHELL` \| `\/bin\/sh` \|\n\| `MAILTO` \| `team2` \|\n\n### ジョブ一覧/,
  );
  assert.ok(sections[2].includes("| 3 |  | `@daily` | `two` |"));
});

test("引用符付きの値をグループ間で継承し、引用符付きの空文字で上書きする", () => {
  const md = markdown(
    parse('A=old\nA=\'last\'\nB="keep"\n@daily one\nA=""\n@hourly two'),
  );
  const sections = md.split(/\n\n(?=## グループ )/);
  assert.doesNotMatch(md, /old/);
  assert.match(sections[1], /\| `A` \| `last` \|\n\| `B` \| `keep` \|/);
  assert.ok(sections[2].includes("| `A` |  |\n| `B` | `keep` |"));
  assert.doesNotMatch(sections[2], /last/);
});

test.each([" x ", "  ", " a|b ", " a\\|b "])(
  "引用符付きの環境変数を Markdown にしても空白を保持する: %j",
  (value) => {
    const result = parseGfm(markdown(parse(`VAR="${value}"`)));
    const table = result.children.find((node) => node.type === "Table");
    assert.ok(table);
    const cell = table.children[1].children[1];
    assert.equal(
      cell.children
        .filter((node) => node.type !== "Html")
        .map((node) => ("value" in node ? node.value : ""))
        .join(""),
      value,
    );
  },
);

test("無効なジョブもグループごとに表示し、末尾の変数に空の表を付けない", () => {
  const md = markdown(
    parse(
      "# @weekly root old\nA=1\n@daily root run\n# @daily root new\nA=2",
      true,
    ),
  );
  const sections = md
    .slice("# Crontab\n\n".length)
    .split(/\n\n(?=## グループ )/);
  assert.equal(sections.length, 3);
  assert.ok(sections[0].includes("| 1 |  | `@weekly` | `root` | `old` |"));
  assert.ok(sections[1].includes("| 1 |  | `@daily` | `root` | `run` |"));
  assert.ok(sections[1].includes("| 2 |  | `@daily` | `root` | `new` |"));
  assert.match(sections[0], /\n### 無効なジョブ\n/);
  assert.match(sections[2], /^## グループ 3\n\n### 環境変数\n/);
  assert.ok(sections[2].endsWith("| `A` | `2` |\n"));
  assert.doesNotMatch(sections[2], /ジョブ/);
});
