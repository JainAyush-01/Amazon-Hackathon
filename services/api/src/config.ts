import { DEMO_SCHOOL_ID } from "@raahrakshak/shared";

export interface ApiConfig {
  tableName: string;
  schoolId: string;
  topicArn: string | null;
  evaluateFunctionName: string | null;
  demoKey: string | null;
  emailDailyCap: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const tableName = env.TABLE_NAME;
  if (!tableName) throw new Error("TABLE_NAME is not set");
  const cap = Number(env.EMAIL_DAILY_CAP ?? "25");
  return {
    tableName,
    schoolId: env.SCHOOL_ID || DEMO_SCHOOL_ID,
    topicArn: env.TOPIC_ARN || null,
    evaluateFunctionName: env.EVALUATE_FUNCTION_NAME || null,
    demoKey: env.DEMO_KEY || null,
    emailDailyCap: Number.isFinite(cap) && cap >= 0 ? cap : 25,
  };
}
