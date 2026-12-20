import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";

export const STACK_NAME = process.env.STACK_NAME ?? "raahrakshak";
export const REGION = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "ap-south-1";
/** The stack AWS SAM creates to hold uploaded code. */
export const SAM_STACK_NAME = "aws-sam-cli-managed-default";

/** A stack's outputs by key, or null when the stack does not exist. */
export async function stackOutputs(stackName: string, region: string = REGION): Promise<Record<string, string> | null> {
  const client = new CloudFormationClient({ region });
  try {
    const { Stacks } = await client.send(new DescribeStacksCommand({ StackName: stackName }));
    const outputs: Record<string, string> = {};
    for (const output of Stacks?.[0]?.Outputs ?? []) {
      if (output.OutputKey && output.OutputValue) outputs[output.OutputKey] = output.OutputValue;
    }
    return outputs;
  } catch (error) {
    if (error instanceof Error && /does not exist/.test(error.message)) return null;
    throw error;
  }
}
