/**
 * Deletes everything RaahRakshak created in AWS:
 * - the voice clips, then the raahrakshak stack (web app, API, functions, table, topic, alarms, logs, bucket);
 * - the stack AWS SAM made for uploading code, after emptying its bucket.
 *
 *   npm run teardown              lists what would be deleted
 *   npm run teardown -- --yes     deletes it
 */
import { DeleteStackCommand, CloudFormationClient, waitUntilStackDeleteComplete } from "@aws-sdk/client-cloudformation";
import { DeleteObjectsCommand, ListObjectVersionsCommand, S3Client } from "@aws-sdk/client-s3";
import { REGION, SAM_STACK_NAME, STACK_NAME, stackOutputs } from "./lib/aws";

const confirmed = process.argv.includes("--yes");
const cloudFormation = new CloudFormationClient({ region: REGION });
const s3 = new S3Client({ region: REGION });

/** Deletes every object, including old versions, so CloudFormation can remove the bucket. */
async function emptyBucket(bucket: string): Promise<number> {
  let deleted = 0;
  let keyMarker: string | undefined;
  let versionMarker: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectVersionsCommand({ Bucket: bucket, KeyMarker: keyMarker, VersionIdMarker: versionMarker }),
    );
    const objects = [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])].flatMap((item) =>
      item.Key ? [{ Key: item.Key, VersionId: item.VersionId }] : [],
    );
    if (objects.length > 0) {
      await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects, Quiet: true } }));
      deleted += objects.length;
    }
    keyMarker = page.IsTruncated ? page.NextKeyMarker : undefined;
    versionMarker = page.IsTruncated ? page.NextVersionIdMarker : undefined;
  } while (keyMarker);
  return deleted;
}

async function deleteStack(stackName: string): Promise<void> {
  await cloudFormation.send(new DeleteStackCommand({ StackName: stackName }));
  await waitUntilStackDeleteComplete({ client: cloudFormation, maxWaitTime: 1200 }, { StackName: stackName });
}

const app = await stackOutputs(STACK_NAME);
const sam = await stackOutputs(SAM_STACK_NAME);

console.log(`Region ${REGION}`);
console.log(app ? `- stack ${STACK_NAME}, with clips bucket ${app.ClipsBucketName ?? "(none)"}` : `- stack ${STACK_NAME}: not found`);
console.log(sam ? `- stack ${SAM_STACK_NAME}, with upload bucket ${sam.SourceBucket ?? "(none)"}` : `- stack ${SAM_STACK_NAME}: not found`);
if (!confirmed) {
  console.log("Nothing was deleted. Run `npm run teardown -- --yes` to delete the above.");
  process.exit(0);
}

if (app) {
  if (app.ClipsBucketName) console.log(`Emptied ${app.ClipsBucketName}: ${await emptyBucket(app.ClipsBucketName)} objects`);
  await deleteStack(STACK_NAME);
  console.log(`Deleted stack ${STACK_NAME}`);
}
if (sam) {
  if (sam.SourceBucket) console.log(`Emptied ${sam.SourceBucket}: ${await emptyBucket(sam.SourceBucket)} objects`);
  await deleteStack(SAM_STACK_NAME);
  console.log(`Deleted stack ${SAM_STACK_NAME}`);
}
console.log("Done.");
