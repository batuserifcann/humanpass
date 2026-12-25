import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../scripts/package-research.mjs", import.meta.url));
const delivery = ".sisyphus/delivery";

const REQUIRED = [
  "AGENTS.md",
  "README.md",
  "package.json",
  "package-lock.json",
  "playwright.lab.config.ts",
  "playwright.measurement.config.ts",
  "playwright.risk-v2.config.ts",
  "docs/ekip-gelistirme-plani.md",
  "docs/study-methods.md",
  "docs/deney-sonuclari.md",
  "docs/bitirme-raporu.md",
  "docs/demo-senaryosu.md",
  "docs/teslim-manifesti.md",
  "docs/teslim-kontrol-listesi.md",
  "docs/savunma.md",
  "docs/arastirma-durumu.md",
  "docs/study-data-policy.md",
  "docs/study-risk-v2.md",
  "docs/study-risk-v2-acceptance.md",
  "docs/ajan-vakasi.md",
  "research/README.md",
  "research/automation.ts",
  "research/requirements.txt",
  "scripts/benchmark.ts",
  "scripts/check-research.mjs",
  "scripts/package-research.mjs",
  "scripts/run-risk-v2.ts",
  "scripts/report-risk-v2.ts",
  "scripts/independent-risk-v2.ts",
  "scripts/audit-independent-risk-v2.ts",
  "tests/e2e/research-lab.spec.ts",
];

const BASE_FILES: Record<string, string> = {
  ...Object.fromEntries(REQUIRED.map(file => [file, `içerik: ${file}\n`])),
  ".gitignore": "node_modules\n.sisyphus/\n",
  ".nvmrc": "22\n",
  ".github/workflows/ci.yml": "name: ci\n",
  ".env": "GIZLI=1\n",
  "data/excluded.md": "dışlanmış veri\n",
};

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function gitEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if (
      key === "GIT_DIR" ||
      key === "GIT_WORK_TREE" ||
      key === "GIT_INDEX_FILE" ||
      key === "GIT_COMMON_DIR" ||
      key === "GIT_OBJECT_DIRECTORY" ||
      key === "GIT_ALTERNATE_OBJECT_DIRECTORIES" ||
      key === "GIT_CONFIG_COUNT" ||
      key.startsWith("GIT_CONFIG_KEY_") ||
      key.startsWith("GIT_CONFIG_VALUE_")
    ) {
      delete env[key];
    }
  }
  return {
    ...env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_COUNT: "2",
    GIT_CONFIG_KEY_0: "core.hooksPath",
    GIT_CONFIG_VALUE_0: "/dev/null",
    GIT_CONFIG_KEY_1: "core.excludesFile",
    GIT_CONFIG_VALUE_1: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
  };
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnv() }).trim();
}

function writeFiles(dir: string, files: Record<string, string>) {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  }
}

function commitAll(dir: string, message = "test") {
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", message);
}

function createRepo(files: Record<string, string> = BASE_FILES): string {
  const dir = mkdtempSync(join(tmpdir(), "hp-delivery-"));
  temps.push(dir);
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "commit.gpgsign", "false");
  writeFiles(dir, files);
  commitAll(dir);
  return dir;
}

type CliResult = { status: number; stdout: string; stderr: string };

function cli(cwd: string, ...args: string[]): CliResult {
  try {
    const stdout = execFileSync(process.execPath, [script, ...args], {
      cwd,
      encoding: "utf8",
      env: gitEnv(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, stdout, stderr: "" };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failure.status ?? 1, stdout: failure.stdout ?? "", stderr: failure.stderr ?? "" };
  }
}

function archiveOf(dir: string): { revision: string; archive: string } {
  const revision = git(dir, "rev-parse", "HEAD");
  return { revision, archive: join(dir, delivery, `humanpass-${revision.slice(0, 12)}.zip`) };
}

function listZip(archive: string): string[] {
  return execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" })
    .split("\n")
    .filter(entry => entry !== "" && !entry.endsWith("/"));
}

function refreshChecksum(archive: string) {
  const sha256 = createHash("sha256").update(readFileSync(archive)).digest("hex");
  writeFileSync(archive + ".sha256", `${sha256}  ${basename(archive)}\n`);
  const manifest = JSON.parse(readFileSync(archive + ".json", "utf8")) as Record<string, unknown>;
  writeFileSync(archive + ".json", JSON.stringify({ ...manifest, sha256 }, null, 2) + "\n");
}

function rewriteArchive(
  dir: string,
  archive: string,
  options: { revision?: string; extra?: string; omit?: string[]; virtual?: Record<string, string> } = {},
) {
  const manifest = JSON.parse(readFileSync(archive + ".json", "utf8")) as { files: string[] };
  const virtual = options.virtual ?? {};
  const omitted = new Set(["SOURCE_REVISION", ...(options.omit ?? []), ...Object.keys(virtual)]);
  const files = manifest.files.filter(file => !omitted.has(file));
  const args = [
    "archive",
    "--format=zip",
    "--output=" + archive,
    "--add-virtual-file=SOURCE_REVISION:" + (options.revision ?? git(dir, "rev-parse", "HEAD")),
  ];
  if (options.extra) args.push("--add-virtual-file=" + options.extra);
  for (const [file, content] of Object.entries(virtual)) {
    args.push(`--add-virtual-file=${file}:${content}`);
  }
  args.push("HEAD", "--", ...files);
  execFileSync("git", args, { cwd: dir, encoding: "utf8", env: gitEnv() });
  refreshChecksum(archive);
}

describe("package-research", () => {
  it("paketi üretir, geçerli yolları korur ve --verify geçer", () => {
    const dir = createRepo();
    const generated = cli(dir);
    expect(generated.status, generated.stderr).toBe(0);

    const { revision, archive } = archiveOf(dir);
    expect(existsSync(archive)).toBe(true);

    const manifest = JSON.parse(readFileSync(archive + ".json", "utf8")) as {
      revision: string;
      files: string[];
    };
    expect(manifest.revision).toBe(revision);
    expect(manifest.files).toEqual(expect.arrayContaining([
      ".github/workflows/ci.yml",
      ".gitignore",
      ".nvmrc",
      "playwright.measurement.config.ts",
      "playwright.risk-v2.config.ts",
      "SOURCE_REVISION",
    ]));
    expect(manifest.files).not.toContain(".env");
    expect(manifest.files).not.toContain("data/excluded.md");

    const listed = listZip(archive);
    expect([...listed].sort()).toEqual([...manifest.files].sort());
    expect(execFileSync("unzip", ["-p", archive, "SOURCE_REVISION"], { encoding: "utf8" })).toBe(revision);

    const verified = cli(dir, "--verify");
    expect(verified.status, verified.stderr).toBe(0);
  });

  it("zorunlu belge eksikse üretmez", () => {
    const files = { ...BASE_FILES };
    delete files["docs/bitirme-raporu.md"];
    const dir = createRepo(files);

    const result = cli(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("docs/bitirme-raporu.md");
    expect(existsSync(join(dir, delivery))).toBe(false);
  });

  it.each([
    ["docs/.ENV.local.md", "Hassas"],
    ["docs/.env.md", "Hassas"],
    ["research/data/katilimci.md", "Veri"],
    ["docs/sekme\tadli.md", "Güvenli olmayan"],
    ["docs/satir\nsonlu.md", "Güvenli olmayan"],
    ["docs/joker*.md", "Güvenli olmayan"],
    ["docs/iki:nokta.md", "Güvenli olmayan"],
  ])("güvensiz yolu reddeder: %j", (file, message) => {
    const dir = createRepo({ ...BASE_FILES, [file]: "x" });

    const result = cli(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(message);
    expect(existsSync(join(dir, delivery))).toBe(false);
  });

  it("sembolik bağlantıyı reddeder", () => {
    const dir = createRepo();
    symlinkSync("AGENTS.md", join(dir, "docs", "bag.md"));
    commitAll(dir, "symlink");

    const result = cli(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("dosya türü");
  });

  it("üretimden önce --verify yan etki oluşturmaz", () => {
    const dir = createRepo();

    const result = cli(dir, "--verify");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("bulunamadı");
    expect(existsSync(join(dir, delivery))).toBe(false);
  });

  it("--verify sonrasındaki fazladan bağımsız değişkeni reddeder", () => {
    const dir = createRepo();
    expect(cli(dir).status).toBe(0);

    const result = cli(dir, "--verify", "fazladan");
    expect(result.status, result.stderr).not.toBe(0);
  });

  it("değiştirilmiş arşivi --verify reddeder", () => {
    const dir = createRepo();
    expect(cli(dir).status).toBe(0);
    const { archive } = archiveOf(dir);
    appendFileSync(archive, "bozuk");

    const result = cli(dir, "--verify");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("SHA256");
  });

  it("değiştirilmiş manifesti --verify reddeder", () => {
    const dir = createRepo();
    expect(cli(dir).status).toBe(0);
    const { archive } = archiveOf(dir);
    const manifest = JSON.parse(readFileSync(archive + ".json", "utf8")) as { files: string[] };
    manifest.files = manifest.files.slice(0, -1);
    writeFileSync(archive + ".json", JSON.stringify(manifest, null, 2) + "\n");

    const result = cli(dir, "--verify");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("dosya listesi");
  });

  it("yenilenmiş SHA256 ile yanlış SOURCE_REVISION içeren arşivi reddeder", () => {
    const dir = createRepo();
    expect(cli(dir).status).toBe(0);
    const { archive } = archiveOf(dir);
    rewriteArchive(dir, archive, { revision: "0".repeat(40) });

    const result = cli(dir, "--verify");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("SOURCE_REVISION");
  });

  it("yenilenmiş SHA256 ile fazla dosya içeren arşivi reddeder", () => {
    const dir = createRepo();
    expect(cli(dir).status).toBe(0);
    const { archive } = archiveOf(dir);
    rewriteArchive(dir, archive, { extra: "fazladan.txt:sürpriz" });

    const result = cli(dir, "--verify");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("beklenmeyen dosya");
  });

  it("yenilenmiş SHA256 ile aynı dosya adlarını ve SOURCE_REVISION'ı koruyan değiştirilmiş arşivi reddeder", () => {
    const dir = createRepo();
    expect(cli(dir).status).toBe(0);
    const { archive } = archiveOf(dir);
    const manifest = JSON.parse(readFileSync(archive + ".json", "utf8")) as { files: string[] };

    rewriteArchive(dir, archive, {
      omit: ["README.md"],
      virtual: { "README.md": "değiştirilmiş README içeriği\n" },
    });

    expect([...listZip(archive)].sort()).toEqual([...manifest.files].sort());

    // Doğrulayıcı arşivi commit'ten bellekte yeniden ürettiği için içerik değişikliği yakalanır.
    const result = cli(dir, "--verify");
    expect(result.status, result.stderr).not.toBe(0);
  });

  it("yenilenmiş SHA256 ile bozuk arşivi --verify reddeder", () => {
    const dir = createRepo();
    expect(cli(dir).status).toBe(0);
    const { archive } = archiveOf(dir);
    writeFileSync(archive, "bu bir zip değil");
    refreshChecksum(archive);

    const result = cli(dir, "--verify");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("bütünlük");
  });
});
