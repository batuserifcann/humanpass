import { readFileSync } from "node:fs";
import { hasKeys } from "@/lib/study/fields";
import { humanSlice, pilotReport } from "@/research/visit-report";
import { batches, observations, session } from "@/tests/fixtures/study.synthetic";

try {
  const args = process.argv.slice(2);
  const synthetic = args.length === 0;
  if (!synthetic && (args.length !== 1 || args[0] !== "--stdin")) throw new Error();
  const input: unknown = synthetic
    ? { visits: [{ session, batches, observations }] }
    : JSON.parse(readFileSync(0, "utf8"));
  let counts;
  if (hasKeys(input, ["visits"])) counts = pilotReport(input.visits);
  else if (hasKeys(input, ["visits", "humanManifest"])) counts = humanSlice(input.visits, input.humanManifest);
  else throw new Error();
  console.log(JSON.stringify({ source: synthetic ? "synthetic" : "local-input", counts }, null, 2));
} catch {
  // Do not echo malformed input, file paths, or identifiers.
  console.error("Geçersiz girdi. Ziyaret dosyasını ve izin manifestini kontrol et.");
  process.exitCode = 1;
}
