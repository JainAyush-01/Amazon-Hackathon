type Level = "info" | "warn" | "error";

/** One JSON line per event, so CloudWatch Logs Insights can filter on any field. */
export function log(level: Level, event: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, event, ...fields });
  if (level === "error") console.error(line);
  else console.log(line);
}

/**
 * Publishes a count through CloudWatch's embedded metric format. Written straight to stdout so Lambda
 * does not prefix the line, which would stop CloudWatch from reading it as a metric.
 */
export function countMetric(name: string, service: string, value = 1): void {
  const record = {
    _aws: {
      Timestamp: Date.now(),
      CloudWatchMetrics: [{ Namespace: "RaahRakshak", Dimensions: [["Service"]], Metrics: [{ Name: name, Unit: "Count" }] }],
    },
    Service: service,
    [name]: value,
  };
  process.stdout.write(`${JSON.stringify(record)}\n`);
}
