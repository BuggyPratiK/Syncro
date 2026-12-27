import { logger } from "../utils/logger";

/** The part of CloudWatch's alarm event that the off switches use. */
export interface AlarmEvent {
  alarmData?: { alarmName?: string; state?: { value?: string } };
}

/** Whether an alarm is really going off, so that a stray call cannot shut an API off. */
export function isActiveAlarm(event: AlarmEvent): boolean {
  if (event.alarmData?.state?.value === "ALARM") return true;
  logger.warn("Off switch called without an active alarm; nothing changed", {
    alarmName: event.alarmData?.alarmName,
  });
  return false;
}
