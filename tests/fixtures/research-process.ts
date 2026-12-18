// Runs in a separate Node process against a temporary database created by the test.
import { POST as assess } from "@/app/api/research/assess/route";
import { POST as commit } from "@/app/api/research/actions/route";
import { cookie, grant, testPolicy } from "./research-db";

async function run() {
  const [, , file, assessmentId] = process.argv;
  process.env.HUMANPASS_STUDY_DB = file;
  process.env.HUMANPASS_RISK_POLICY = testPolicy;
  const vote = { operationId: "op-003", optionId: "a" };
  const request = new Request("http://localhost/api/research/" + (assessmentId ? "actions" : "assess"), {
    method: "POST", headers: { cookie: "hp_study=" + cookie, "content-type": "application/json" },
    body: JSON.stringify(assessmentId ? { ...vote, assessmentId, grant } : vote),
  });
  const response = await (assessmentId ? commit : assess)(request);
  console.log(JSON.stringify({ status: response.status, body: await response.json() }));
}
void run();
