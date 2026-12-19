import { PublishCommand, type SNSClient } from "@aws-sdk/client-sns";
import type { EmailStatus } from "@raahrakshak/shared";
import { log } from "../log";
import type { DataStore } from "../store/data-store";

export interface EmailMessage {
  subject: string;
  body: string;
  /** "dispatcher" reaches the in-charge only; "all" also reaches the test parent inbox (SNS filter policy). */
  audience: "dispatcher" | "all";
}

export interface Notifier {
  send(message: EmailMessage, realNow: string): Promise<EmailStatus>;
}

/** Publishes to the SNS topic, at most `dailyCap` emails a day so a stuck loop can never run up a bill. */
export class SnsNotifier implements Notifier {
  constructor(
    private readonly sns: SNSClient,
    private readonly topicArn: string,
    private readonly store: DataStore,
    private readonly dailyCap: number,
  ) {}

  async send(message: EmailMessage, realNow: string): Promise<EmailStatus> {
    if (!(await this.store.useDailyAllowance("EMAIL", realNow, this.dailyCap))) {
      log("warn", "email_daily_cap_reached", { cap: this.dailyCap });
      return "DAILY_CAP_REACHED";
    }
    try {
      await this.sns.send(
        new PublishCommand({
          TopicArn: this.topicArn,
          Subject: message.subject.replace(/[^\x20-\x7e]/g, "").slice(0, 99),
          Message: message.body,
          MessageAttributes: { audience: { DataType: "String", StringValue: message.audience } },
        }),
      );
      return "PUBLISHED";
    } catch (error) {
      log("error", "sns_publish_failed", { error: error instanceof Error ? error.message : String(error) });
      return "FAILED";
    }
  }
}

/** Used when no topic is configured, e.g. on the local server: nothing is sent. */
export class DisabledNotifier implements Notifier {
  async send(): Promise<EmailStatus> {
    return "NOT_CONFIGURED";
  }
}
