// Package committed sources only. No working-directory copies, participant data or test traces.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const run = (command, args) => execFileSync(command, args, { encoding: "utf8" });
const git = (...args) => run("git", args).trim();

const deliveryDir = ".sisyphus/delivery";
const roots = [
  ".gitignore", ".nvmrc", "AGENTS.md", "README.md", "package.json", "package-lock.json",
  "tsconfig.json", "next-env.d.ts", "next.config.ts", "eslint.config.mjs", "postcss.config.mjs",
  "tailwind.config.ts", "vitest.config.ts", "playwright.config.ts",
  "playwright.research.config.ts", "playwright.lab.config.ts", ".github/workflows/ci.yml", "app", "lib",
  "research", "scripts", "tests", "docs",
  "playwright.measurement.config.ts", "playwright.risk-v2.config.ts",
];
const archivedForms = new Set(["research/participant-template.csv", "docs/consent-template.md"]);
const required = [
  "AGENTS.md", "README.md", "package.json", "package-lock.json", "playwright.lab.config.ts",
  "playwright.measurement.config.ts", "playwright.risk-v2.config.ts",
  "docs/arastirma-durumu.md", "docs/study-data-policy.md",
  "docs/ekip-gelistirme-plani.md", "docs/study-methods.md", "docs/deney-sonuclari.md",
  "docs/bitirme-raporu.md", "docs/demo-senaryosu.md", "docs/teslim-manifesti.md",
  "docs/teslim-kontrol-listesi.md", "docs/savunma.md",
  "docs/study-risk-v2.md", "docs/study-risk-v2-acceptance.md", "docs/ajan-vakasi.md",
  "research/README.md", "research/automation.ts", "research/requirements.txt",
  "scripts/benchmark.ts", "scripts/check-research.mjs", "scripts/package-research.mjs",
  "scripts/run-risk-v2.ts", "scripts/report-risk-v2.ts",
  "scripts/independent-risk-v2.ts", "scripts/audit-independent-risk-v2.ts",
  "tests/e2e/research-lab.spec.ts",
];
const sensitiveBasename = /^(\.netrc|\.npmrc|\.pypirc|\.git-credentials|\.htpasswd|\.pgpass|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|\.DS_Store)$/i;

function assertSafePath(path) {
  if (/[\t\n\r]/.test(path)) throw new Error("Güvenli olmayan dosya yolu (sekme/satır sonu): " + JSON.stringify(path));
  if (/[*?:[\]\\]/.test(path)) throw new Error("Güvenli olmayan dosya yolu (pathspec joker/iki nokta): " + path);
  const parts = path.split("/");
  if (parts.some(part => part.toLowerCase() === "data")) throw new Error("Veri dizini paketlenemez: " + path);
  if (parts.some(part => /^\.env/i.test(part) || sensitiveBasename.test(part))) {
    throw new Error("Hassas dosya paketlenemez: " + path);
  }
  if (parts.some(part => part.startsWith(".")) && !roots.includes(path) && path !== "lib/.gitkeep") {
    throw new Error("Gizli dosya veya dizin paketlenemez: " + path);
  }
}

function collectFiles(revision) {
  const entries = run("git", ["ls-tree", "-r", "-z", revision, "--", ...roots]).split("\0").filter(Boolean);
  const files = [];
  for (const entry of entries) {
    const tab = entry.indexOf("\t");
    if (tab < 0) throw new Error("Beklenmeyen git ls-tree çıktısı.");
    const meta = entry.slice(0, tab);
    const path = entry.slice(tab + 1);
    assertSafePath(path);
    if (!meta.startsWith("100644 blob ") && !meta.startsWith("100755 blob ")) {
      throw new Error("Beklenmeyen dosya türü (sembolik bağlantı veya alt modül): " + path);
    }
    if (archivedForms.has(path)) continue;
    if (!roots.includes(path) && !/\.(ts|tsx|mjs|css|md|gitkeep|py)$/.test(path)
      && !["research/requirements.txt", "app/icon.svg", "scripts/tsconfig.research.json"].includes(path)) {
      throw new Error("Paket listesi incelenmeli: " + path);
    }
    files.push(path);
  }
  return files;
}

function assertRequired(files) {
  for (const path of required) {
    if (!files.includes(path)) throw new Error("Eksik zorunlu dosya: " + path);
  }
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function archiveInfo(revision) {
  const name = "humanpass-" + revision.slice(0, 12) + ".zip";
  return { name, archive: join(deliveryDir, name) };
}

function archiveArgs(revision, files, output) {
  return [
    "archive", "--format=zip", ...(output ? ["--output=" + output] : []),
    "--add-virtual-file=SOURCE_REVISION:" + revision, revision, "--", ...files,
  ];
}

function verify(revision = git("rev-parse", "HEAD"), files = collectFiles(revision)) {
  assertRequired(files);
  const { name, archive } = archiveInfo(revision);
  if (!existsSync(archive)) throw new Error("Doğrulanacak arşiv bulunamadı: " + archive);

  const checksum = sha256(archive);
  const shaFile = archive + ".sha256";
  const manifestFile = archive + ".json";
  if (!existsSync(shaFile)) throw new Error("Eksik yan dosya: " + shaFile);
  if (!existsSync(manifestFile)) throw new Error("Eksik yan dosya: " + manifestFile);
  if (readFileSync(shaFile, "utf8") !== checksum + "  " + name + "\n") {
    throw new Error("SHA256 yan dosyası arşivle eşleşmiyor.");
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  } catch {
    throw new Error("JSON yan dosyası okunamadı: " + manifestFile);
  }
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("JSON yan dosyası geçersiz: " + manifestFile);
  }
  const expectedFiles = [...files, "SOURCE_REVISION"];
  if (manifest.revision !== revision) throw new Error("Yan dosyadaki revizyon HEAD ile eşleşmiyor.");
  if (manifest.sha256 !== checksum) throw new Error("Yan dosyadaki SHA256 arşivle eşleşmiyor.");
  if (manifest.archive !== name) throw new Error("Yan dosyadaki arşiv adı geçersiz: " + manifest.archive);
  if (!Array.isArray(manifest.files) || manifest.files.length !== expectedFiles.length
    || manifest.files.some((file, index) => file !== expectedFiles[index])) {
    throw new Error("Yan dosyadaki dosya listesi güncel değil.");
  }

  try {
    run("unzip", ["-t", archive]);
  } catch {
    throw new Error("Arşiv bütünlük testi başarısız: " + archive);
  }

  const listed = run("unzip", ["-Z1", archive]).split("\n").filter(entry => entry !== "" && !entry.endsWith("/"));
  const seen = new Set();
  for (const path of listed) {
    if (seen.has(path)) throw new Error("Arşivde yinelenen dosya: " + path);
    seen.add(path);
  }
  const expected = new Set(expectedFiles);
  for (const path of listed) {
    if (!expected.has(path)) throw new Error("Arşivde beklenmeyen dosya: " + path);
  }
  for (const path of expectedFiles) {
    if (!seen.has(path)) throw new Error("Arşivde eksik dosya: " + path);
  }

  let embedded;
  try {
    embedded = run("unzip", ["-p", archive, "SOURCE_REVISION"]);
  } catch {
    throw new Error("Arşivde SOURCE_REVISION okunamadı.");
  }
  if (embedded !== revision) throw new Error("SOURCE_REVISION HEAD ile eşleşmiyor.");

  const rebuilt = execFileSync("git", archiveArgs(revision, files), { maxBuffer: 32 * 1024 * 1024 });
  if (!rebuilt.equals(readFileSync(archive))) {
    throw new Error("Arşiv yeniden oluşturulan Git arşiviyle eşleşmiyor: " + archive);
  }
  console.log("Doğrulandı:", archive);
}

function generate() {
  if (git("status", "--porcelain")) throw new Error("Paket için temiz bir Git çalışma alanı gerekiyor.");
  const revision = git("rev-parse", "HEAD");
  const files = collectFiles(revision);
  assertRequired(files);
  const { name, archive } = archiveInfo(revision);
  mkdirSync(deliveryDir, { recursive: true });
  git(...archiveArgs(revision, files, archive));
  const checksum = sha256(archive);
  writeFileSync(archive + ".sha256", checksum + "  " + name + "\n");
  writeFileSync(archive + ".json", JSON.stringify({
    revision, sha256: checksum, archive: name, files: [...files, "SOURCE_REVISION"],
  }, null, 2) + "\n");
  verify(revision, files);
  console.log(archive, checksum);
}

const args = process.argv.slice(2);
if (args.length === 0) generate();
else if (args.length === 1 && args[0] === "--verify") verify();
else throw new Error("Kullanım: node scripts/package-research.mjs [--verify]");
