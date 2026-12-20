/**
 * Builds the web app against the deployed API and publishes it to Amplify Hosting.
 * Run after `sam deploy`, from the repository root:
 *
 *   npm run deploy:web
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { AmplifyClient, CreateDeploymentCommand, GetJobCommand, StartDeploymentCommand } from "@aws-sdk/client-amplify";
import { zipSync } from "fflate";
import { REGION, STACK_NAME, stackOutputs } from "./lib/aws";
import { sleep } from "./lib/http";

const DIST = fileURLToPath(new URL("../apps/web/dist", import.meta.url));
const BRANCH = "main";

const outputs = await stackOutputs(STACK_NAME);
const apiUrl = outputs?.ApiUrl;
const appId = outputs?.AmplifyAppId;
if (!apiUrl || !appId) throw new Error(`Stack ${STACK_NAME} in ${REGION} has no ApiUrl or AmplifyAppId output. Run sam deploy first.`);

console.log(`Building the web app for ${apiUrl}`);
const build = spawnSync("npm run build -w @raahrakshak/web", {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, VITE_API_URL: apiUrl },
});
if (build.status !== 0) process.exit(build.status ?? 1);

function collect(dir: string, files: Record<string, Uint8Array> = {}): Record<string, Uint8Array> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) collect(path, files);
    else files[relative(DIST, path).split(sep).join("/")] = readFileSync(path);
  }
  return files;
}
const archive = zipSync(collect(DIST), { level: 9 });

const amplify = new AmplifyClient({ region: REGION });
const { jobId, zipUploadUrl } = await amplify.send(new CreateDeploymentCommand({ appId, branchName: BRANCH }));
if (!jobId || !zipUploadUrl) throw new Error("Amplify did not return an upload address");
const upload = await fetch(zipUploadUrl, { method: "PUT", body: new Blob([archive]) });
if (!upload.ok) throw new Error(`Uploading the build failed: HTTP ${upload.status}`);
await amplify.send(new StartDeploymentCommand({ appId, branchName: BRANCH, jobId }));

for (let attempt = 0; attempt < 100; attempt++) {
  const { job } = await amplify.send(new GetJobCommand({ appId, branchName: BRANCH, jobId }));
  const status = job?.summary?.status;
  if (status === "SUCCEED") {
    console.log(`Published: ${outputs.WebUrl ?? `https://${BRANCH}.${appId}.amplifyapp.com`}`);
    process.exit(0);
  }
  if (status === "FAILED" || status === "CANCELLED") throw new Error(`Amplify deployment ${jobId} ended as ${status}`);
  await sleep(3000);
}
throw new Error(`Amplify deployment ${jobId} did not finish in five minutes`);
