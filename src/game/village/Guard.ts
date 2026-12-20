/**
 * 배열 칸을 꺼내되, 없으면 바로 멈춘다.
 * 3d-test 코드는 반복문 안에서 범위 안의 칸만 읽는다. noUncheckedIndexedAccess 아래에서
 * 그 가정을 `!` 로 덮지 않고, 어긋나면 어디서 틀렸는지 알 수 있게 오류로 드러낸다.
 */
export function at<T>(list: ArrayLike<T>, index: number): T {
  const value = list[index]
  if (value === undefined) {
    throw new RangeError(`index ${index} is out of range (length ${list.length})`)
  }
  return value
}
