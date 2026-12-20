import { REPLAY_DATE, REPLAY_WINDOW, formatIstTime } from "@raahrakshak/shared";

/** "06:05" on the replay morning (IST) as an ISO timestamp. */
export function replayTimeIso(hhmm: string): string {
  return new Date(Date.parse(`${REPLAY_DATE}T${hhmm}:00+05:30`)).toISOString();
}

/** Every five minutes across the replay window, as HH:mm in IST. */
export function replayTimeOptions(stepMinutes = 5): string[] {
  const options: string[] = [];
  for (let t = Date.parse(REPLAY_WINDOW.start); t <= Date.parse(REPLAY_WINDOW.end); t += stepMinutes * 60_000) {
    options.push(formatIstTime(new Date(t).toISOString()));
  }
  return options;
}
