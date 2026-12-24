import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, sep } from "node:path";

const SOURCE_DIRS = ["app", "lib", "research", "scripts", "tests"];
const EXTRA_SOURCES = ["playwright.measurement.config.ts", "playwright.risk-v2.config.ts", "package.json", "package-lock.json"];

function isSourceFile(path: string): boolean {
  return (
    path.endsWith(".ts") ||
    path.endsWith(".tsx") ||
    path.endsWith(".mjs") ||
    basename(path) === "package.json"
  );
}

function listSources(dir: string): string[] {
  const absDir = join(process.cwd(), dir);
  if (!existsSync(absDir)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(absDir, { recursive: true, encoding: "utf8" })) {
    if (isSourceFile(entry) && statSync(join(absDir, entry)).isFile()) {
      files.push(`${dir}/${entry.split(sep).join("/")}`);
    }
  }
  return files;
}

export function sourceDigest(): string {
  const files = new Set<string>();
  for (const dir of SOURCE_DIRS) {
    for (const file of listSources(dir)) files.add(file);
  }
  for (const file of EXTRA_SOURCES) {
    if (existsSync(join(process.cwd(), file))) files.add(file);
  }
  const hash = createHash("sha256");
  for (const file of [...files].sort()) {
    hash.update(file);
    hash.update("\0");
    hash.update(readFileSync(join(process.cwd(), file)));
    hash.update("\0");
  }
  return hash.digest("hex");
}
