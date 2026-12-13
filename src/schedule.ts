type Field = readonly [min: number, max: number, names?: string];

export const scheduleFields: readonly [Field, Field, Field, Field, Field] = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12, "jan feb mar apr may jun jul aug sep oct nov dec"],
  [0, 7, "sun mon tue wed thu fri sat"],
];

export const specialSchedules = new Map([
  ["@reboot", "起動時に1回"],
  ["@yearly", "毎年1月1日 00:00"],
  ["@annually", "毎年1月1日 00:00"],
  ["@monthly", "毎月1日 00:00"],
  ["@weekly", "毎週日曜 00:00"],
  ["@daily", "毎日 00:00"],
  ["@midnight", "毎日 00:00"],
  ["@hourly", "毎時00分"],
]);

export function expandField(field: string, fieldIndex: number) {
  const [min, max, names] = scheduleFields[fieldIndex];
  const aliases = names?.split(" ") ?? [];
  const number = (value: string) =>
    /^\d+$/.test(value)
      ? Number(value)
      : aliases.indexOf(value.toLowerCase()) + min;
  const values = new Set<number>();

  for (const part of field.split(",")) {
    const [range, stride, ...extra] = part.split("/");
    const random = range.includes("~");
    const step = stride === undefined ? 1 : Number(stride);
    if (extra.length || (stride !== undefined && !/^\d+$/.test(stride))) return;
    if (!Number.isSafeInteger(step) || step < 1) return;
    const [from, to, ...ends] = range.split(random ? "~" : "-");
    if (
      ends.length ||
      (random && stride !== undefined) ||
      (stride !== undefined && range !== "*" && to === undefined)
    )
      return;
    const first = range === "*" || (random && !from) ? min : number(from);
    let last = range === "*" || (random && !to) ? max : number(to ?? from);
    if (first < min || first > max || last < min || last > max) return;
    const rangeEndsOnSunday =
      !random && fieldIndex === 4 && last === 0 && first > last;
    if (rangeEndsOnSunday) last = 7;
    if (first > last) return;
    for (let value = first; value <= last; value += step) values.add(value);
  }

  return [...values].sort((a, b) => a - b);
}

function list(values: string[]) {
  if (values.length < 2) return values[0] ?? "";
  return `${values.slice(0, -1).join("、")}と${values.at(-1)}`;
}

function compactList(values: number[], format: (value: number) => string) {
  const labels: string[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = i;
    while (values[i + 1] === values[i] + 1) i++;
    if (i - start >= 2)
      labels.push(`${format(values[start])}から${format(values[i])}`);
    else labels.push(...values.slice(start, i + 1).map(format));
  }
  return list(labels);
}

const weekdays = ["日曜", "月曜", "火曜", "水曜", "木曜", "金曜", "土曜"];
const pad = (value: number) => String(value).padStart(2, "0");

function describeTime(minutes: number[], hours: number[]) {
  if (hours.length === 24 && minutes.length === 60) return "毎分";
  if (minutes.length === 1 && hours.length <= 6) {
    return hours.map((hour) => `${pad(hour)}:${pad(minutes[0])}`).join(" と ");
  }
  const minuteText =
    minutes.length === 60 ? "毎分" : compactList(minutes, (m) => `${pad(m)}分`);
  if (hours.length === 24) return `毎時${minuteText}`;
  return `${compactList(hours, (h) => `${pad(h)}時台`)}の${minuteText}`;
}

export function describeSchedule(schedule: string): string | undefined {
  schedule = schedule.replace(/^-/, "");
  if (schedule.startsWith("@")) return specialSchedules.get(schedule);

  const fields = schedule.split(/\s+/);
  if (fields.length !== scheduleFields.length) return;
  if (schedule.includes("~") || /-(?:0|sun)(?:\/\d+)?(?:,|$)/i.test(fields[4]))
    return;
  const [minutes, hours, days, months, weekdayValues] = fields.map(expandField);
  if (!minutes || !hours || !days || !months || !weekdayValues) return;
  const [, , day, month, weekday] = fields;
  const time = describeTime(minutes, hours);
  const monthText = month === "*" ? "" : compactList(months, (m) => `${m}月`);
  const dayText = day === "*" ? "" : compactList(days, (d) => `${d}日`);
  const normalizedWeekdays = [...new Set(weekdayValues.map((d) => d % 7))].sort(
    (a, b) => a - b,
  );
  const weekdayText =
    weekday === "*" ? "" : compactList(normalizedWeekdays, (d) => weekdays[d]);

  if (!dayText && !weekdayText) {
    const daily = time.startsWith("毎") ? time : `毎日 ${time}`;
    return monthText ? `${monthText}の${daily}` : daily;
  }
  if (dayText && weekdayText) {
    const conjunction =
      day.startsWith("*") || weekday.startsWith("*") ? "かつ" : "または";
    const calendar = `毎月${dayText}、${conjunction}毎週${weekdayText}`;
    return monthText
      ? `${monthText}のうち（${calendar}）の ${time}`
      : `${calendar}の ${time}`;
  }
  const calendar = dayText
    ? `${monthText ? `${monthText}の` : "毎月"}${dayText}`
    : `${monthText ? `${monthText}の` : ""}${weekdayText}`;
  return `${calendar}の ${time}`;
}
