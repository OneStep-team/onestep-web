import * as THREE from 'three'
import type { TimeOfDay, WeatherType } from '@/types/game'
import { type Collision, spawn } from './Collision'
import { characterTint, playerShade } from './Daylight'
import { createPlayerSprite } from './PlayerSprite'
import { metresPerUnit, unit } from './Terrain'
import { surface } from './Village'

const clamp = THREE.MathUtils.clamp
const DEFAULT_PITCH = 0.21
const DEFAULT_DISTANCE = 5.0
const TARGET_HEIGHT = 1.02

export function createWalk(
  canvas: HTMLCanvasElement,
  stick: HTMLElement,
  draw: () => void,
  collision: Collision,
) {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 120)
  const player = new THREE.Group()
  player.scale.setScalar(unit)
  player.position.set(spawn[0], 0, spawn[1])
  const startYaw = Math.atan2(-2, 9)
  player.rotation.y = startYaw
  const shadow = playerShade()
  const sprite = createPlayerSprite(() => updateCamera())
  player.add(sprite.object, shadow)

  let active = false
  let dialogueLocked = false
  let viewWidth = 1
  let viewHeight = 1
  let baseFov = 55
  let yaw = startYaw,
    pitch = DEFAULT_PITCH,
    distance = DEFAULT_DISTANCE
  let playerOpacity = 1
  let shadowScale = 1
  const target = new THREE.Vector3()
  const moved = new THREE.Vector3()
  const stickInput = new THREE.Vector2()
  const input = new THREE.Vector2()
  const keys = new Set<string>()
  const pointers = new Map<number, THREE.Vector2>()
  let stickId: number | null = null
  let frame = 0,
    last = 0
  // Only explicit pinch/wheel input changes the orbit radius.
  const sightDistance = { value: distance }
  function applyViewOffset(blend: number) {
    if (!viewWidth || !viewHeight) return
    const clamped = clamp(blend, 0, 1)
    if (clamped <= 0.001) {
      camera.clearViewOffset()
    } else {
      const aspect = viewWidth / viewHeight
      const wide = THREE.MathUtils.smoothstep(aspect, 1, 1.8)
      camera.setViewOffset(
        viewWidth,
        viewHeight,
        0,
        -viewHeight * (0.075 * wide * clamped),
        viewWidth,
        viewHeight,
      )
    }
    camera.updateProjectionMatrix()
  }
  function updateCamera() {
    target.copy(player.position).multiplyScalar(metresPerUnit)
    target.y += TARGET_HEIGHT
    const horizontal = distance * Math.cos(pitch)
    camera.position
      .set(horizontal * Math.sin(yaw), distance * Math.sin(pitch), horizontal * Math.cos(yaw))
      .add(target)
    sightDistance.value = distance
    camera.lookAt(target)
    sprite.face(yaw, player.rotation.y)
    draw()
  }
  function reset() {
    yaw = startYaw
    pitch = DEFAULT_PITCH
    distance = DEFAULT_DISTANCE
    updateCamera()
  }
  function tick(now: number) {
    frame = 0
    const dt = clamp((now - last) / 1000, 0, 0.05)
    last = now
    const key = (code: string) => Number(keys.has(code))
    input.set(
      key('KeyD') + key('ArrowRight') - key('KeyA') - key('ArrowLeft'),
      key('KeyS') + key('ArrowDown') - key('KeyW') - key('ArrowUp'),
    )
    if (input.lengthSq()) {
      input.setLength(key('ShiftLeft') || key('ShiftRight') ? 5 : 3)
    } else {
      const amount = stickInput.length()
      if (amount < 0.12) {
        sprite.step(0)
        updateCamera()
        return
      }
      input.copy(stickInput).setLength(amount > 0.88 ? 5 : (3 * (amount - 0.12)) / 0.76)
    }
    const dx = input.x * Math.cos(yaw) + input.y * Math.sin(yaw)
    const dz = -input.x * Math.sin(yaw) + input.y * Math.cos(yaw)
    const before = moved.copy(player.position)
    collision.move(player.position, dx * dt * unit, dz * dt * unit)
    const metres = Math.hypot(player.position.x - before.x, player.position.z - before.z) / unit
    sprite.step(metres, dt)
    player.position.y = surface(player.position.x, player.position.z)
    player.rotation.y = Math.atan2(-dx, -dz)
    updateCamera()
    frame = requestAnimationFrame(tick)
  }
  function start() {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  function moveStick(e: PointerEvent) {
    if (stickId !== e.pointerId) return
    const rect = stick.getBoundingClientRect()
    const range = rect.width * 0.32
    stickInput
      .set(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
      .divideScalar(range)
      .clampLength(0, 1)
    stick.style.setProperty('--x', stickInput.x * range + 'px')
    stick.style.setProperty('--y', stickInput.y * range + 'px')
    start()
  }
  function releaseStick() {
    stickId = null
    stickInput.set(0, 0)
    stick.style.removeProperty('--x')
    stick.style.removeProperty('--y')
  }
  function stop() {
    if (frame) sprite.step(0)
    cancelAnimationFrame(frame)
    frame = 0
    keys.clear()
    pointers.clear()
    releaseStick()
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  stick.addEventListener(
    'pointerdown',
    (e) => {
      if (!active || stickId !== null || e.button !== 0) return
      stickId = e.pointerId
      stick.setPointerCapture(e.pointerId)
      moveStick(e)
    },
    options,
  )
  stick.addEventListener('pointermove', moveStick, options)
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!active || e.button !== 0 || pointers.size >= 2) return
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY))
    },
    options,
  )
  for (const event of ['lostpointercapture', 'pointerup', 'pointercancel'] as const) {
    stick.addEventListener(
      event,
      (e) => {
        if (e.pointerId === stickId) releaseStick()
      },
      options,
    )
    canvas.addEventListener(event, (e) => pointers.delete(e.pointerId), options)
  }
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const next = new THREE.Vector2(e.clientX, e.clientY)
      if (pointers.size === 2) {
        const other = [...pointers.values()].find((p) => p !== prev)!
        distance = clamp(
          (distance * Math.max(10, prev.distanceTo(other))) / Math.max(10, next.distanceTo(other)),
          2.4,
          9,
        )
      } else {
        yaw -= (next.x - prev.x) * 0.007
        pitch = clamp(pitch + (next.y - prev.y) * 0.005, 0.1, 1.25)
      }
      prev.copy(next)
      updateCamera()
    },
    options,
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!active) return
      e.preventDefault()
      distance = clamp(distance + e.deltaY * 0.004, 2.4, 9)
      updateCamera()
    },
    { ...options, passive: false },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|ShiftLeft|ShiftRight)$/.test(e.code)) {
        keys.add(e.code)
        start()
      } else if (e.code === 'KeyF') {
        sprite.wave()
      }
    },
    options,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), options)
  window.addEventListener('blur', stop, options)
  document.addEventListener('visibilitychange', stop, options)
  return {
    camera,
    player,
    reset,
    sightDistance,
    /** 서 있는 동안의 숨쉬기 (초 단위 시간) */
    animate: sprite.animate,
    resize(width: number, height: number) {
      viewWidth = width
      viewHeight = height
      const aspect = width / height
      camera.aspect = aspect
      // Keep the horizon and the path ahead visible without changing orbit distance.
      baseFov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(1 / aspect)), 49, 55)
      if (dialogueLocked) {
        camera.clearViewOffset()
        camera.updateProjectionMatrix()
      } else {
        camera.fov = baseFov
        applyViewOffset(1)
      }
    },
    setViewOffsetBlend: applyViewOffset,
    setPlayerOpacity(opacity: number) {
      const clamped = clamp(opacity, 0, 1)
      playerOpacity = clamped
      sprite.setOpacity(clamped)
      shadow.material.opacity = clamped * shadowScale
      player.visible = clamped > 0.01
    },
    setAtmosphere(weather: WeatherType, timeOfDay: TimeOfDay) {
      const tint = characterTint(weather, timeOfDay)
      sprite.setTint(tint.spriteColor)
      shadowScale = tint.shadowScale
      shadow.material.opacity = playerOpacity * shadowScale
    },
    getCameraSnapshot() {
      target.copy(player.position).multiplyScalar(metresPerUnit)
      target.y += TARGET_HEIGHT
      return {
        position: camera.position.clone(),
        target: target.clone(),
        fov: camera.fov,
        aspect: camera.aspect,
      }
    },
    setDialogueLocked(locked: boolean) {
      dialogueLocked = locked
      if (!locked && viewWidth && viewHeight) {
        camera.fov = baseFov
        applyViewOffset(1)
        updateCamera()
      }
    },
    setPlayerAt(xUnits: number, zUnits: number, yawRad?: number) {
      player.position.set(xUnits, surface(xUnits, zUnits), zUnits)
      if (yawRad !== undefined) {
        yaw = yawRad
        player.rotation.y = yawRad
      }
    },
    enable(value: boolean) {
      active = value
      if (!dialogueLocked) {
        player.visible = true
      }
      stop()
      if (active && !dialogueLocked) updateCamera()
    },
    dispose() {
      stop()
      shadow.material.map?.dispose()
      sprite.dispose()
      events.abort()
    },
  }
}
