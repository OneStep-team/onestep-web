/** 로컬 시간대 기준 어제 날짜(YYYY-MM-DD). 서버 @Past 검증과 맞춘다 */
export function localYesterdayIso(now = new Date()): string {
  const date = new Date(now.getTime())
  date.setDate(date.getDate() - 1)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
