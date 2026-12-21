import { readFileSync } from "node:fs";
import { withStudy } from "@/lib/server/study-store";
import { humanSlice } from "./visit-report";
import { hasKeys } from "@/lib/study/fields";

const data: unknown = JSON.parse(readFileSync(0, "utf8"));
if (
  !hasKeys(data, ["participantCode", "humanManifest"]) ||
  !Array.isArray(data.humanManifest) ||
  !data.humanManifest.length ||
  data.humanManifest.some((r) => r.participantCode !== data.participantCode)
)
  throw new Error("Provide only the verified participant's visits");
const manifest = data.humanManifest;
console.log(
  withStudy(false, (db) => {
    const visits = manifest.map((r) => {
      const row = db
        .prepare("SELECT visit_json FROM study_sessions WHERE study_session_id=?")
        .get(r.studySessionId);
      if (!row) throw new Error("UNMATCHED_VISIT");
      return JSON.parse(String(row.visit_json));
    });
    humanSlice(visits, manifest);
    const remove = db.prepare("DELETE FROM study_sessions WHERE study_session_id=?");
    for (const row of manifest) remove.run(row.studySessionId);
    return { deleted: manifest.length, derivedCopiesRequireRemoval: true };
  })
);
