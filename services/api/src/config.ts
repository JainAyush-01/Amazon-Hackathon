import { DEMO_SCHOOL_ID } from "@raahrakshak/shared";

export interface ApiConfig {
  tableName: string;
  schoolId: string;
  topicArn: string | null;
  evaluateFunctionName: string | null;
  demoKey: string | null;
  emailDailyCap: number;
  clipsBucket: string | null;
  voiceDailyCharCap: number;
}

function wholeNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const tableName = env.TABLE_NAME;
  if (!tableName) throw new Error("TABLE_NAME is not set");
  return {
    tableName,
    schoolId: env.SCHOOL_ID || DEMO_SCHOOL_ID,
    topicArn: env.TOPIC_ARN || null,
    evaluateFunctionName: env.EVALUATE_FUNCTION_NAME || null,
    demoKey: env.DEMO_KEY || null,
    emailDailyCap: wholeNumber(env.EMAIL_DAILY_CAP, 25),
    clipsBucket: env.CLIPS_BUCKET || null,
    voiceDailyCharCap: wholeNumber(env.VOICE_DAILY_CHAR_CAP, 20_000),
  };
}
