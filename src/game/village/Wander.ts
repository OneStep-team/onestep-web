import type { Collision } from './Collision'
import { surface } from './Village'
import { unit } from './Terrain'

/*
 * 마을 주민이 자기 자리 주변을 돌아다니는 움직임. 그림(2D·3D)은 모르고 위치·방향·걷는 중인지만 정한다.
 * 3D 모델을 붙일 때는 walking 으로 Walk·Idle 클립을 고르고 heading 을 rotation.y 에 넣는다.
 */
/** 걷는 빠르기 (m/s) */
const SPEED = 0.7

/**
 * @param roam 자기 자리에서 벗어나는 최대 거리 (m)
 * @param stopDistance 주인공이 이 거리(m) 안에 오면 멈춘다. 겹치지 않게 충돌 반지름 합(0.65m)보다 커야 한다
 */
export function createWanderer(
  [homeX, homeZ]: readonly [x: number, z: number],
  collision: Collision,
  roam: number,
  stopDistance: number,
  random: () => number = Math.random,
) {
  const rest = () => 1.5 + random() * 3
  let wait = rest()
  let targetX = homeX
  let targetZ = homeZ
  const state = {
    x: homeX,
    y: surface(homeX, homeZ),
    z: homeZ,
    r: 0.3 * unit,
    /** 바라보는 각. 0 이면 +Z 를 본다 (GLB 정면과 같다) */
    heading: 0,
    walking: false,
    /** 자기 자리로 바로 옮기고 잠시 쉰다 */
    goHome() {
      state.x = homeX
      state.y = surface(homeX, homeZ)
      state.z = homeZ
      state.walking = false
      wait = rest()
    },
    /** dt 초만큼 움직이고 걸은 거리(m)를 돌려준다. 좌표는 마을 지도 단위 */
    update(dt: number, player: { x: number; z: number }) {
      state.walking = false
      if (Math.hypot(player.x - state.x, player.z - state.z) < stopDistance * unit) {
        return 0
      }
      if (wait > 0) {
        wait -= dt
        if (wait <= 0) {
          const angle = random() * Math.PI * 2
          const reach = Math.sqrt(random()) * roam * unit
          targetX = homeX + Math.cos(angle) * reach
          targetZ = homeZ + Math.sin(angle) * reach
        }
        return 0
      }
      const dx = targetX - state.x
      const dz = targetZ - state.z
      const left = Math.hypot(dx, dz)
      const step = Math.min(left, SPEED * unit * dt)
      const { x, z } = state
      if (step > 0) {
        collision.move(state, (dx / left) * step, (dz / left) * step, state)
      }
      const moved = Math.hypot(state.x - x, state.z - z)
      // 도착했거나 벽에 막히면 쉬었다가 다른 곳으로 간다
      if (step === left || moved < step * 0.3) {
        wait = rest()
      }
      if (moved > 0) {
        state.walking = true
        state.heading = Math.atan2(state.x - x, state.z - z)
        state.y = surface(state.x, state.z)
      }
      return moved / unit
    },
  }
  collision.movers.push(state)
  return state
}
