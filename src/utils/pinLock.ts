/** 보호자 PIN 잠금 해제까지 남은 시간(ms). 이미 풀렸거나 잘못된 값이면 0 */
export function pinLockRemainingMs(
  lockedUntil: string | Date | null | undefined,
  nowMs = Date.now(),
): number {
  if (!lockedUntil) {
    return 0
  }
  const untilMs = lockedUntil instanceof Date ? lockedUntil.getTime() : new Date(lockedUntil).getTime()
  if (!Number.isFinite(untilMs)) {
    return 0
  }
  return Math.max(0, untilMs - nowMs)
}
