import assert from "node:assert/strict";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test, vi } from "vitest";
import { writeOutput } from "../src/output";

vi.mock("node:fs", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs")>();
  return {
    ...original,
    openSync: vi.fn(original.openSync),
    closeSync: vi.fn(original.closeSync),
    writeFileSync: vi.fn(original.writeFileSync),
    fchmodSync: vi.fn(original.fchmodSync),
    renameSync: vi.fn(original.renameSync),
  };
});

const directories: string[] = [];

function fixture() {
  const directory = fs.mkdtempSync(join(tmpdir(), "cron2md-output-"));
  directories.push(directory);
  const input = join(directory, "source.cron");
  const output = join(directory, "output.md");
  fs.writeFileSync(input, "@daily echo example");
  return { directory, input, output };
}

afterEach(() => {
  vi.clearAllMocks();
  for (const directory of directories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test.each(["open", "write", "chmod", "close", "rename"])(
  "%s の失敗時に既存ファイルを保持し、一時ファイルを残さない",
  async (stage) => {
    const { directory, input, output } = fixture();
    fs.writeFileSync(output, "previous");
    const error = new Error("保存失敗");
    if (stage === "open") {
      vi.mocked(fs.openSync).mockImplementationOnce(() => {
        throw error;
      });
    } else if (stage === "write") {
      const original =
        await vi.importActual<typeof import("node:fs")>("node:fs");
      vi.mocked(fs.writeFileSync).mockImplementationOnce(
        (file, content, options) => {
          original.writeFileSync(file, String(content).slice(0, 2), options);
          throw error;
        },
      );
    } else if (stage === "chmod") {
      vi.mocked(fs.fchmodSync).mockImplementationOnce(() => {
        throw error;
      });
    } else if (stage === "close") {
      vi.mocked(fs.closeSync).mockImplementationOnce(() => {
        throw error;
      });
    } else {
      vi.mocked(fs.renameSync).mockImplementationOnce(() => {
        throw error;
      });
    }
    assert.throws(() => writeOutput(output, "replacement", input), error);
    assert.equal(fs.readFileSync(output, "utf8"), "previous");
    assert.deepEqual(fs.readdirSync(directory).sort(), [
      "output.md",
      "source.cron",
    ]);
  },
);

test("新規ファイルの置き換え失敗時も一時ファイルを残さない", () => {
  const { directory, input, output } = fixture();
  vi.mocked(fs.renameSync).mockImplementationOnce(() => {
    throw new Error("置き換え失敗");
  });
  assert.throws(
    () => writeOutput(output, "replacement", input),
    /置き換え失敗/,
  );
  assert.equal(fs.existsSync(output), false);
  assert.deepEqual(fs.readdirSync(directory), ["source.cron"]);
});

test.skipIf(process.platform === "win32")(
  "既存ファイルのアクセス権を引き継ぐ",
  () => {
    const { input, output } = fixture();
    fs.writeFileSync(output, "previous", { mode: 0o640 });
    writeOutput(output, "replacement", input);
    assert.equal(fs.readFileSync(output, "utf8"), "replacement");
    assert.equal(fs.statSync(output).mode & 0o777, 0o640);
  },
);

test.skipIf(process.platform === "win32")(
  "新規ファイルは所有者だけが読み書きできる",
  () => {
    const { input, output } = fixture();
    writeOutput(output, "replacement", input);
    assert.equal(fs.statSync(output).mode & 0o777, 0o600 & ~process.umask());
  },
);
