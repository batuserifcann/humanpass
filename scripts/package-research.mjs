// Package committed sources only. No working-directory copies, participant data or test traces.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
if (git("status", "--porcelain")) throw new Error("Paket için temiz bir Git çalışma alanı gerekiyor.");
const revision = git("rev-parse", "HEAD");
const dir = ".sisyphus/delivery";
const name = "humanpass-" + revision.slice(0, 12) + ".zip";
const archive = join(dir, name);
const roots = [
  ".env.example", ".gitignore", ".nvmrc", "AGENTS.md", "README.md", "package.json", "package-lock.json",
  "tsconfig.json", "next-env.d.ts", "next.config.ts", "eslint.config.mjs", "postcss.config.mjs",
  "tailwind.config.ts", "hardhat.config.ts", "vitest.config.ts", "playwright.config.ts",
  "playwright.research.config.ts", "playwright.lab.config.ts", ".github/workflows/ci.yml", "app", "components", "hooks", "lib", "types", "contracts",
  "research", "scripts", "test", "tests", "docs",
];
const entries = git("ls-tree", "-r", "-z", revision, "--", ...roots).split("\0").filter(Boolean);
const archivedForms = new Set(["research/participant-template.csv", "docs/consent-template.md"]);
const files = entries.filter(entry => !archivedForms.has(entry.split("\t")[1])).map(entry => {
  const [meta, path] = entry.split("\t");
  if (!meta.startsWith("100644 blob ") && !meta.startsWith("100755 blob ")) throw new Error("Beklenmeyen dosya türü");
  if (!roots.includes(path) && !/\.(ts|tsx|mjs|css|sol|md|gitkeep|py)$/.test(path)
    && !["research/requirements.txt", "app/icon.svg", "lib/abi/HumanPass.json", "scripts/tsconfig.research.json"].includes(path)) throw new Error("Paket listesi incelenmeli: " + path);
  return path;
});
for (const required of ["AGENTS.md", "README.md", "docs/ekip-gelistirme-plani.md", "research/README.md", "research/automation.ts", "scripts/benchmark.ts", "docs/study-methods.md", "docs/deney-sonuclari.md"]) {
  if (!files.includes(required)) throw new Error("Eksik ekip belgesi: " + required);
}
mkdirSync(dir, { recursive: true });
git("archive", "--format=zip", "--output=" + archive, "--add-virtual-file=SOURCE_REVISION:" + revision,
  revision, "--", ...files);
const sha256 = createHash("sha256").update(readFileSync(archive)).digest("hex");
writeFileSync(archive + ".sha256", sha256 + "  " + name + "\n");
writeFileSync(archive + ".json", JSON.stringify({
  revision, sha256, archive: name, files: [...files, "SOURCE_REVISION"],
}, null, 2) + "\n");
console.log(archive, sha256);
