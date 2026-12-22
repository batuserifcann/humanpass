import { spawnSync } from "node:child_process";
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../scripts/check-research.mjs", import.meta.url));
const revision = "a".repeat(40);
const driftRevision = "b".repeat(40);

type Dirty = "never" | "start" | "end" | "always";

type RunOptions = {
  args?: string[];
  archive?: boolean;
  driftRevision?: string;
  dirty?: Dirty;
  npmFail?: string;
  sourceRevision?: string;
};

type Check = {
  command: string;
  durationMs: number;
  passed: boolean;
  exitCode: number | null;
  signal: string | null;
};

type Report = {
  commit: string;
  archive: boolean;
  full: boolean;
  node: string;
  cleanAtStart: boolean | null;
  startedAt: string;
  synthetic: boolean;
  checks: Check[];
  cleanAtEnd: boolean | null;
  sameRevision: boolean;
  passed: boolean;
};

type RunEntry = { name: string; report: Report };

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const npmStub = `#!/bin/sh
echo "npm $*" >> "$STUB_LOG"
if [ -n "$STUB_NPM_FAIL" ]; then
  case "$*" in
    *"$STUB_NPM_FAIL"*) exit 1 ;;
  esac
fi
exit 0
`;

const gitStub = `#!/bin/sh
echo "git $*" >> "$STUB_LOG"
case "$1" in
  rev-parse)
    count=$(cat "$STUB_REV_COUNT" 2>/dev/null || echo 0)
    count=$((count + 1))
    echo "$count" > "$STUB_REV_COUNT"
    if [ -n "$STUB_DRIFT_REVISION" ] && [ "$count" -ge 3 ]; then
      echo "$STUB_DRIFT_REVISION"
    else
      echo "$STUB_REVISION"
    fi
    ;;
  status)
    count=$(cat "$STUB_STATUS_COUNT" 2>/dev/null || echo 0)
    count=$((count + 1))
    echo "$count" > "$STUB_STATUS_COUNT"
    dirty=0
    case "$STUB_DIRTY" in
      always) dirty=1 ;;
      start) [ "$count" -eq 1 ] && dirty=1 ;;
      end) [ "$count" -eq 2 ] && dirty=1 ;;
    esac
    [ "$dirty" -eq 1 ] && echo " M changed.txt"
    exit 0
    ;;
  *) exit 1 ;;
esac
exit 0
`;

const writeStub = (dir: string, name: string, body: string): void => {
  const file = join(dir, name);
  writeFileSync(file, body);
  chmodSync(file, 0o755);
};

const makeDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "check-research-"));
  dirs.push(dir);
  return dir;
};

const run = (dir: string, options: RunOptions = {}) => {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeStub(bin, "npm", npmStub);
  writeStub(bin, "git", gitStub);
  if (options.archive) writeFileSync(join(dir, "SOURCE_REVISION"), options.sourceRevision ?? revision);

  const log = join(dir, "commands.log");
  const started = spawnSync(process.execPath, [script, ...(options.args ?? [])], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      STUB_LOG: log,
      STUB_REVISION: revision,
      STUB_DRIFT_REVISION: options.driftRevision ?? "",
      STUB_DIRTY: options.dirty ?? "never",
      STUB_NPM_FAIL: options.npmFail ?? "",
      STUB_REV_COUNT: join(dir, "rev.count"),
      STUB_STATUS_COUNT: join(dir, "status.count"),
    },
  });

  const commands = existsSync(log)
    ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean)
    : [];
  const reportPath = join(dir, ".sisyphus/evidence/research-check.json");
  const report = existsSync(reportPath)
    ? JSON.parse(readFileSync(reportPath, "utf8")) as Report
    : undefined;
  const runsDir = join(dir, ".sisyphus/evidence/checks");
  const runs = existsSync(runsDir)
    ? readdirSync(runsDir).sort().map(name => ({
      name,
      report: JSON.parse(readFileSync(join(runsDir, name), "utf8")) as Report,
    }))
    : [];

  return { status: started.status, signal: started.signal, commands, report, runs };
};

const fresh = (options: RunOptions = {}) => run(makeDir(), options);

describe("check-research", () => {
  it("rejects a typo flag before running anything", () => {
    const { status, commands, report, runs } = fresh({ args: ["--ful"] });

    expect(status).toBe(1);
    expect(commands).toEqual([]);
    expect(report).toBeUndefined();
    expect(runs).toEqual([]);
  });

  it("rejects a repeated --full flag before running anything", () => {
    const { status, commands, report } = fresh({ args: ["--full", "--full"] });

    expect(status).toBe(1);
    expect(commands).toEqual([]);
    expect(report).toBeUndefined();
  });

  it("fails fast and records the failing check's exit code", () => {
    const { status, commands, report } = fresh({ npmFail: "run lint" });
    const npmCommands = commands.filter(command => command.startsWith("npm "));

    expect(status).toBe(1);
    expect(npmCommands).toEqual(["npm run lint"]);
    expect(report?.checks).toHaveLength(1);
    expect(report?.checks[0]).toMatchObject({
      command: "npm run lint", passed: false, exitCode: 1, signal: null,
    });
    expect(report?.passed).toBe(false);
  });

  for (const dirty of ["start", "end", "always"] as const) {
    it(`never passes a dirty Git --full run at the ${dirty} boundary`, () => {
      const { status, report } = fresh({ args: ["--full"], dirty });

      expect(status).toBe(1);
      expect(report?.full).toBe(true);
      expect(report?.checks).toHaveLength(9);
      expect(report?.checks.every(check => check.passed)).toBe(true);
      expect(report?.sameRevision).toBe(true);
      expect(report?.passed).toBe(false);
      if (dirty !== "end") expect(report?.cleanAtStart).toBe(false);
      if (dirty !== "start") expect(report?.cleanAtEnd).toBe(false);
    });
  }

  it("still runs local checks in a dirty tree", () => {
    const { status, report } = fresh({ dirty: "always" });

    expect(status).toBe(0);
    expect(report?.full).toBe(false);
    expect(report?.checks).toHaveLength(4);
    expect(report?.cleanAtStart).toBe(false);
    expect(report?.cleanAtEnd).toBe(false);
    expect(report?.passed).toBe(true);
  });

  it("passes a clean Git --full run and mirrors it into per-run evidence", () => {
    const { status, report, runs } = fresh({ args: ["--full"] });

    expect(status).toBe(0);
    expect(report?.archive).toBe(false);
    expect(report?.cleanAtStart).toBe(true);
    expect(report?.cleanAtEnd).toBe(true);
    expect(report?.sameRevision).toBe(true);
    expect(report?.checks).toHaveLength(9);
    expect(report?.checks.every(check =>
      check.passed && check.exitCode === 0 && check.signal === null)).toBe(true);
    expect(report?.passed).toBe(true);
    expect(runs).toHaveLength(1);
    const runEntry: RunEntry | undefined = runs[0];
    expect(runEntry?.report).toEqual(report);
  });

  it("fails when the revision changes during the run", () => {
    const { status, report } = fresh({ driftRevision });

    expect(status).toBe(1);
    expect(report?.commit).toBe(revision);
    expect(report?.sameRevision).toBe(false);
    expect(report?.passed).toBe(false);
  });

  it("keeps a failed archive attempt after a later passing run", () => {
    const dir = makeDir();
    const first = run(dir, { archive: true, npmFail: "run test:research" });

    expect(first.status).toBe(1);
    expect(first.report?.archive).toBe(true);
    expect(first.report?.cleanAtStart).toBeNull();
    expect(first.report?.cleanAtEnd).toBeNull();
    expect(first.report?.passed).toBe(false);
    expect(first.runs).toHaveLength(1);
    const firstRun: RunEntry | undefined = first.runs[0];
    expect(firstRun).toBeDefined();
    if (!firstRun) throw new Error("missing first run evidence");
    expect(firstRun.report.passed).toBe(false);

    const second = run(dir, { archive: true, args: ["--full"] });

    expect(second.status).toBe(0);
    expect(second.report?.archive).toBe(true);
    expect(second.report?.full).toBe(true);
    expect(second.report?.cleanAtStart).toBeNull();
    expect(second.report?.cleanAtEnd).toBeNull();
    expect(second.report?.checks).toHaveLength(9);
    expect(second.report?.passed).toBe(true);
    expect(second.runs).toHaveLength(2);
    expect(second.runs.find(entry => entry.name === firstRun.name)?.report).toEqual(firstRun.report);
    expect(second.runs.map(entry => entry.report.passed).sort()).toEqual([false, true]);
  });
});
