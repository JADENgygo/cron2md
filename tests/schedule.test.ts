import assert from "node:assert/strict";
import { test } from "vitest";
import { describeSchedule } from "../src/schedule";

test.each([
  ["5\t2 * * *", "毎日 02:05"],
  ["15 * * * *", "毎時15分"],
  ["* * * * *", "毎分"],
  ["0 9 * * MON-FRI", "月曜から金曜の 09:00"],
  ["0 9,18 * * *", "毎日 09:00 と 18:00"],
  ["*/35 * * * *", "毎時00分と35分"],
  ["0 9 1 * MON", "毎月1日、または毎週月曜の 09:00"],
  ["0 9 */20 * MON", "毎月1日と21日、かつ毎週月曜の 09:00"],
  ["0 9 * * 0,7", "日曜の 09:00"],
  [
    "5,35 8-18/2 * JAN,MAR MON-FRI",
    "1月と3月の月曜から金曜の 08時台、10時台、12時台、14時台、16時台と18時台の05分と35分",
  ],
  ["@reboot", "起動時に1回"],
  ["-0 2 * * *", "毎日 02:00"],
  ["-@daily", "毎日 00:00"],
  ["@hourly", "毎時00分"],
  ["@daily", "毎日 00:00"],
  ["@midnight", "毎日 00:00"],
  ["@weekly", "毎週日曜 00:00"],
  ["@monthly", "毎月1日 00:00"],
  ["@yearly", "毎年1月1日 00:00"],
  ["@annually", "毎年1月1日 00:00"],
])("%s に説明を付ける", (schedule, expected) => {
  assert.equal(describeSchedule(schedule), expected);
});

test.each([
  "50-10 * * * *",
  "5/10 * * * *",
  "*/0 * * * *",
  "0 9 * * FRI-SUN",
  "0 9 * * 5-0/2",
  "0~30 2 * * *",
])("%s に説明を付けない", (schedule) => {
  assert.equal(describeSchedule(schedule), undefined);
});
