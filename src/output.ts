import { randomUUID } from "node:crypto";
import {
  closeSync,
  fchmodSync,
  fstatSync,
  lstatSync,
  openSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

export function writeOutput(file: string, content: string, input: string) {
  const destination = resolve(file);
  if (input !== "-" && destination === resolve(input)) {
    throw new Error("入力と出力に同じファイルは指定できません");
  }
  const existing = lstatSync(destination, { throwIfNoEntry: false });
  if (existing) {
    if (!existing.isFile()) {
      throw new Error("出力先には通常のファイルを指定してください");
    }
    const source = input === "-" ? fstatSync(0) : statSync(input);
    if (source.dev === existing.dev && source.ino === existing.ino) {
      throw new Error("入力と出力に同じファイルは指定できません");
    }
  }
  const temporary = join(dirname(destination), `.cron2md-${randomUUID()}`);
  let descriptor: number | undefined = openSync(temporary, "wx", 0o600);
  let committed = false;
  try {
    writeFileSync(descriptor, content, { encoding: "utf8" });
    if (existing) fchmodSync(descriptor, existing.mode & 0o777);
    closeSync(descriptor);
    descriptor = undefined;
    renameSync(temporary, destination);
    committed = true;
  } finally {
    try {
      if (descriptor !== undefined) closeSync(descriptor);
    } finally {
      if (!committed) rmSync(temporary, { force: true });
    }
  }
}
