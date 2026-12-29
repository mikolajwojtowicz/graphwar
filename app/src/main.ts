import './style.css'
import { compile, type EvalFunction } from 'mathjs'

type Point = { x: number; y: number }
type Soldier = Point & { alive: boolean; angle: number }
type Player = { name: string; color: string; soldiers: Soldier[]; currentSoldier: number }
type Crater = { x: number; y: number; radius: number; depth: number }
type Obstacle = { id: number; x: number; y: number; radius: number; holes: Crater[] }
type HitTarget = { playerIndex: number; soldierIndex: number }
type ShotResult = {
  points: Point[]
  hitTargets: HitTarget[]
  obstacles: Obstacle[]
  impactPoint?: Point
}
type EquationMode = 'normal' | 'first' | 'second'

const WORLD = { left: -25, right: 25, bottom: -15, top: 15 }
const canvasWidth = 900
const canvasHeight = 520
const SOLDIER_RADIUS = 7 / 770 * (WORLD.right - WORLD.left)
const SOLDIER_HIT_RADIUS = 10 / canvasWidth * (WORLD.right - WORLD.left)
const EXPLOSION_RADIUS = 12 / 770 * (WORLD.right - WORLD.left)
const STEP_SIZE = 0.01
const MAX_STEP_DISTANCE = Math.sqrt(0.001)
const MIN_X_STEP = 0.00001
const TURN_TIME = 60
const PLAYER_COUNT = 2
const SOLDIERS_PER_PLAYER = 2

const players: Player[] = [
  { name: 'ORBIT', color: '#ff8a4c', soldiers: [], currentSoldier: 0 },
  { name: 'VECTOR', color: '#58d6d0', soldiers: [], currentSoldier: 0 },
]
const obstacles: Obstacle[] = []

let activePlayer = 0
let lastTrajectory: Point[] = []
let trajectoryColor = players[0].color
let isAnimating = false
let animationToken = 0
let message = 'Write a function, then fire.'
let turnStartedAt = 0
let turnTimeRemaining = TURN_TIME
let turnTimer: number | undefined

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">∿</span>
        <div>
          <strong>GRAPHWAR</strong>
          <span>MATHEMATICAL ARTILLERY</span>
        </div>
      </div>
      <div class="match-chip"><span class="live-dot"></span> LOCAL MATCH</div>
    </header>

    <div class="content">
      <aside class="control-panel">
        <div class="eyebrow">TURN <span id="turn-number">01</span></div>
        <h1><span id="active-name">ORBIT</span><br><em>is plotting.</em></h1>
        <p class="lede">The curve is your weapon. Shape a path through the grid and catch your opponent.</p>

        <div class="players" aria-label="Players">
          <div class="player-card active" id="player-0">
            <span class="player-swatch orange"></span>
            <div><strong>ORBIT</strong><small>PLAYER ONE</small></div>
            <span class="player-state">READY</span>
          </div>
          <div class="player-card" id="player-1">
            <span class="player-swatch aqua"></span>
            <div><strong>VECTOR</strong><small>PLAYER TWO</small></div>
            <span class="player-state">WAITING</span>
          </div>
        </div>

        <form id="fire-form" class="fire-form">
          <label for="function-input">EQUATION <span>y · y' · y''</span></label>
          <div class="input-wrap">
            <span>y =</span>
            <input id="function-input" value="sin(x / 2) * 4" autocomplete="off" spellcheck="false" />
          </div>
          <div class="examples">TRY <button type="button" data-function="sin(x / 2) * 4">WAVE</button><button type="button" data-function="x ^ 2 / 12">ARC</button><button type="button" data-function="x / 2">RAMP</button></div>
          <div class="history" aria-label="Function history">
            <span>HISTORY</span>
            <div id="history-list"></div>
          </div>
          <div class="angle-control">
            <label for="angle-input"><span>FIRING ANGLE · y''</span><output id="angle-value">0°</output></label>
            <input id="angle-input" type="range" min="-90" max="90" value="0" step="1" />
          </div>
          <button class="fire-button" type="submit"><span>FIRE CURVE</span><span aria-hidden="true">↗</span></button>
          <p class="error" id="error" role="alert"></p>
        </form>

        <button class="reset-button" type="button" id="reset-button">↺ RESET MATCH</button>
      </aside>

      <section class="arena-panel" aria-label="Graphwar battlefield">
        <div class="arena-meta"><span><i class="legend-line"></i> TRAJECTORY PREVIEW</span><span id="status-message">${message}</span></div>
        <div class="arena-frame">
          <canvas id="battlefield" width="${canvasWidth}" height="${canvasHeight}" aria-label="Graphwar battlefield"></canvas>
          <div class="axis-label axis-x">x</div>
          <div class="axis-label axis-y">y</div>
          <div class="game-over" id="game-over" hidden>
            <span class="game-over-kicker">MATCH COMPLETE</span>
            <strong id="winner-name">ORBIT WINS</strong>
            <span>The curve found its mark.</span>
            <button type="button" id="play-again">PLAY AGAIN <span aria-hidden="true">↗</span></button>
          </div>
        </div>
        <div class="arena-footer">
          <span>REPEAT THE IMPACT TO OPEN A DEEPER CRATER</span>
          <span class="coordinates">X −25&nbsp;&nbsp;→&nbsp;&nbsp;+25</span>
        </div>
      </section>
    </div>
  </main>
`

const canvas = document.querySelector<HTMLCanvasElement>('#battlefield')!
const ctx = canvas.getContext('2d')!
const functionInput = document.querySelector<HTMLInputElement>('#function-input')!
const error = document.querySelector<HTMLParagraphElement>('#error')!
const statusMessage = document.querySelector<HTMLSpanElement>('#status-message')!
const form = document.querySelector<HTMLFormElement>('#fire-form')!
const resetButton = document.querySelector<HTMLButtonElement>('#reset-button')!
const gameOver = document.querySelector<HTMLDivElement>('#game-over')!
const winnerName = document.querySelector<HTMLElement>('#winner-name')!
const playAgain = document.querySelector<HTMLButtonElement>('#play-again')!
const historyList = document.querySelector<HTMLDivElement>('#history-list')!
const angleInput = document.querySelector<HTMLInputElement>('#angle-input')!
const angleValue = document.querySelector<HTMLOutputElement>('#angle-value')!
const historyKey = 'graphwar-function-history'
let functionHistory: string[] = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) ?? '[]')
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string').slice(0, 12) : []
  } catch {
    return []
  }
})()

const mathScope = {
  ln: Math.log,
  log: Math.log10,
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sen: Math.sin,
  tg: Math.tan,
  log10: Math.log10,
  log2: Math.log2,
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function randomizePlayers() {
  for (let playerIndex = 0; playerIndex < PLAYER_COUNT; playerIndex += 1) {
    const direction = playerIndex === 0 ? -1 : 1
    const player = players[playerIndex]
    player.soldiers = []
    for (let soldierIndex = 0; soldierIndex < SOLDIERS_PER_PLAYER; soldierIndex += 1) {
      let spawn = {
        x: direction < 0 ? -18 - soldierIndex : 18 + soldierIndex,
        y: -8 + soldierIndex * 3,
      }
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const candidate = {
          x: randomBetween(direction < 0 ? -21 : 10, direction < 0 ? -10 : 21),
          y: randomBetween(-11 + soldierIndex * 2.5, -6 + soldierIndex * 2.5),
        }
        const terrainFree = obstacles.every((obstacle) =>
          Math.hypot(candidate.x - obstacle.x, candidate.y - obstacle.y) > obstacle.radius + SOLDIER_RADIUS,
        )
        const soldiersFree = players.every((otherPlayer) =>
          otherPlayer.soldiers.every((otherSoldier) =>
            Math.hypot(candidate.x - otherSoldier.x, candidate.y - otherSoldier.y) > SOLDIER_RADIUS * 3,
          ),
        )
        if (terrainFree && soldiersFree) {
          spawn = candidate
          break
        }
      }
      player.soldiers.push({ ...spawn, alive: true, angle: 0 })
    }
    player.currentSoldier = 0
  }
}

function randomizeObstacles() {
  obstacles.length = 0
  const obstacleCount = Math.floor(randomBetween(5, 10))
  for (let id = 1; id <= obstacleCount; id += 1) {
    obstacles.push({
      id,
      x: randomBetween(-10, 10),
      y: randomBetween(-8, 3),
      radius: randomBetween(1.5, 4.2),
      holes: [],
    })
  }
}

function toScreen(point: Point): Point {
  return {
    x: ((point.x - WORLD.left) / (WORLD.right - WORLD.left)) * canvasWidth,
    y: canvasHeight - ((point.y - WORLD.bottom) / (WORLD.top - WORLD.bottom)) * canvasHeight,
  }
}

function draw() {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight)
  ctx.fillStyle = '#101922'
  ctx.fillRect(0, 0, canvasWidth, canvasHeight)

  ctx.strokeStyle = 'rgba(142, 186, 192, 0.12)'
  ctx.lineWidth = 1
  for (let x = WORLD.left; x <= WORLD.right; x += 5) {
    const point = toScreen({ x, y: WORLD.bottom })
    ctx.beginPath()
    ctx.moveTo(point.x, 0)
    ctx.lineTo(point.x, canvasHeight)
    ctx.stroke()
  }
  for (let y = WORLD.bottom; y <= WORLD.top; y += 5) {
    const point = toScreen({ x: WORLD.left, y })
    ctx.beginPath()
    ctx.moveTo(0, point.y)
    ctx.lineTo(canvasWidth, point.y)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(194, 230, 226, 0.35)'
  ctx.beginPath()
  ctx.moveTo(toScreen({ x: 0, y: WORLD.bottom }).x, 0)
  ctx.lineTo(toScreen({ x: 0, y: WORLD.top }).x, canvasHeight)
  ctx.moveTo(0, toScreen({ x: WORLD.left, y: 0 }).y)
  ctx.lineTo(canvasWidth, toScreen({ x: WORLD.right, y: 0 }).y)
  ctx.stroke()

  obstacles.forEach((obstacle) => {
    const center = toScreen(obstacle)
    const radius = obstacle.radius / (WORLD.right - WORLD.left) * canvasWidth
    ctx.save()
    ctx.fillStyle = '#45545a'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(216, 240, 234, 0.13)'
    ctx.beginPath()
    ctx.arc(center.x - radius * 0.25, center.y - radius * 0.25, radius * 0.43, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2)
    ctx.clip()
    obstacle.holes.forEach((hole) => {
      const crater = toScreen(hole)
      const craterRadius = hole.radius / (WORLD.right - WORLD.left) * canvasWidth
      ctx.fillStyle = '#0b1218'
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)'
      ctx.shadowBlur = 8 + hole.depth * 2
      ctx.beginPath()
      ctx.arc(crater.x, crater.y, craterRadius, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
    })
    ctx.restore()
  })

  if (lastTrajectory.length > 1) {
    ctx.save()
    ctx.setLineDash([7, 7])
    ctx.lineWidth = 3
    ctx.strokeStyle = trajectoryColor
    ctx.shadowColor = trajectoryColor
    ctx.shadowBlur = 14
    ctx.beginPath()
    lastTrajectory.forEach((point, index) => {
      const screen = toScreen(point)
      if (index === 0) ctx.moveTo(screen.x, screen.y)
      else ctx.lineTo(screen.x, screen.y)
    })
    ctx.stroke()
    ctx.restore()
  }

  players.forEach((player, playerIndex) => {
    player.soldiers.forEach((soldier, soldierIndex) => {
      const screen = toScreen(soldier)
      ctx.save()
      ctx.globalAlpha = soldier.alive ? 1 : 0.2
      ctx.fillStyle = player.color
      ctx.shadowColor = player.color
      ctx.shadowBlur = playerIndex === activePlayer && soldierIndex === player.currentSoldier ? 22 : 10
      ctx.beginPath()
      ctx.arc(screen.x, screen.y, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.fillStyle = '#101922'
      ctx.beginPath()
      ctx.arc(screen.x - 3, screen.y - 2, 2, 0, Math.PI * 2)
      ctx.arc(screen.x + 3, screen.y - 2, 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#d8f0ea'
      ctx.font = '600 12px "IBM Plex Mono", monospace'
      ctx.textAlign = 'center'
      ctx.fillText(`${player.name} ${soldierIndex + 1}`, screen.x, screen.y + 30)
      ctx.restore()
    })
  })
}

function equationParts(expression: string): { mode: EquationMode; body: string } {
  const trimmed = expression.trim()
  const second = trimmed.match(/^y''\s*=\s*(.+)$/i)
  if (second) return { mode: 'second', body: second[1] }
  const first = trimmed.match(/^y'\s*=\s*(.+)$/i)
  if (first) return { mode: 'first', body: first[1] }
  const normal = trimmed.match(/^y\s*=\s*(.+)$/i)
  return { mode: 'normal', body: normal ? normal[1] : trimmed }
}

function finite(value: number, message: string): number {
  if (!Number.isFinite(value)) throw new Error(message)
  return value
}

function renderFunctionHistory() {
  historyList.replaceChildren()
  functionHistory.forEach((expression) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = expression
    button.title = expression
    button.addEventListener('click', () => {
      functionInput.value = expression
      functionInput.focus()
    })
    historyList.append(button)
  })
}

function rememberFunction(expression: string) {
  functionHistory = [expression, ...functionHistory.filter((item) => item !== expression)].slice(0, 12)
  try {
    localStorage.setItem(historyKey, JSON.stringify(functionHistory))
  } catch {
    // History still works for this session if storage is unavailable.
  }
  renderFunctionHistory()
}

function compileFunction(expression: string): EvalFunction {
  try {
    return compile(expression)
  } catch {
    throw new Error('That equation could not be parsed.')
  }
}

function adaptiveNormalPoints(fn: EvalFunction, soldier: Soldier, direction: number): Point[] {
  const evaluate = (x: number) => Number(fn.evaluate({ ...mathScope, x }))
  const baseX = soldier.x
  const baseValue = finite(evaluate(baseX), `The function does not produce a finite value at x = ${baseX.toFixed(2)}.`)
  const nextValue = evaluate(baseX + STEP_SIZE)
  const tangent = Number.isFinite(nextValue) ? Math.atan((nextValue - baseValue) / STEP_SIZE) : 0
  const launchAngle = direction < 0 ? Math.PI - tangent : tangent
  const startX = soldier.x + SOLDIER_RADIUS * Math.cos(launchAngle)
  const startY = soldier.y + SOLDIER_RADIUS * Math.sin(launchAngle)
  const offset = startY - evaluate(startX)
  const points: Point[] = [{ x: startX, y: startY }]
  let x = startX

  for (let index = 0; index < 5000; index += 1) {
    let step = Math.abs(STEP_SIZE)
    let nextX = x + direction * step
    let nextY = evaluate(nextX) + offset
    let attempts = 0
    while (
      attempts < 20 &&
      Number.isFinite(nextY) &&
      Math.hypot(nextX - x, nextY - points[points.length - 1].y) > MAX_STEP_DISTANCE &&
      step > MIN_X_STEP
    ) {
      step /= 2
      nextX = x + direction * step
      nextY = evaluate(nextX) + offset
      attempts += 1
    }
    if (!Number.isFinite(nextY)) break
    const point = { x: nextX, y: nextY }
    if (point.x < WORLD.left || point.x > WORLD.right || point.y < WORLD.bottom || point.y > WORLD.top) break
    points.push(point)
    x = nextX
  }
  return points
}

function rk4Step(
  fn: (x: number, y: number, yp?: number) => number,
  x: number,
  y: number,
  step: number,
  yp?: number,
): { y: number; yp?: number } {
  if (yp === undefined) {
    const k1 = fn(x, y)
    const k2 = fn(x + step / 2, y + step * k1 / 2)
    const k3 = fn(x + step / 2, y + step * k2 / 2)
    const k4 = fn(x + step, y + step * k3)
    return { y: y + step * (k1 + 2 * k2 + 2 * k3 + k4) / 6 }
  }
  const k11 = yp
  const k12 = fn(x, y, yp)
  const k21 = yp + step * k12 / 2
  const k22 = fn(x + step / 2, y + step * k11 / 2, yp + step * k12 / 2)
  const k31 = yp + step * k22 / 2
  const k32 = fn(x + step / 2, y + step * k21 / 2, yp + step * k22 / 2)
  const k41 = yp + step * k32
  const k42 = fn(x + step, y + step * k31, yp + step * k32)
  return {
    y: y + step * (k11 + 2 * k21 + 2 * k31 + k41) / 6,
    yp: yp + step * (k12 + 2 * k22 + 2 * k32 + k42) / 6,
  }
}

function adaptiveOdePoints(
  fn: (x: number, y: number, yp?: number) => number,
  soldier: Soldier,
  direction: number,
  secondOrder: boolean,
): Point[] {
  const angle = soldier.angle
  let x = soldier.x + direction * SOLDIER_RADIUS * Math.cos(angle)
  let y = soldier.y + SOLDIER_RADIUS * Math.sin(angle)
  let yp = secondOrder ? direction * Math.tan(angle) : undefined
  const points: Point[] = [{ x, y }]

  for (let index = 0; index < 5000; index += 1) {
    let step = direction * STEP_SIZE
    let result = rk4Step(fn, x, y, step, yp)
    let attempts = 0
    while (
      attempts < 20 &&
      result.yp !== undefined &&
      Math.hypot(step, result.y - y) > MAX_STEP_DISTANCE &&
      Math.abs(step) > MIN_X_STEP
    ) {
      step /= 2
      result = rk4Step(fn, x, y, step, yp)
      attempts += 1
    }
    if (!Number.isFinite(result.y) || (result.yp !== undefined && !Number.isFinite(result.yp))) break
    x += step
    y = result.y
    yp = result.yp
    if (x < WORLD.left || x > WORLD.right || y < WORLD.bottom || y > WORLD.top) break
    points.push({ x, y })
  }
  return points
}

function getCurrentSoldier(playerIndex = activePlayer): Soldier {
  return players[playerIndex].soldiers[players[playerIndex].currentSoldier]
}

function updateAngleUi() {
  const degrees = Math.round(getCurrentSoldier().angle * 180 / Math.PI)
  angleInput.value = String(degrees)
  angleValue.value = `${degrees}°`
}

function isSolidAt(point: Point): Obstacle[] {
  return obstacles.filter((obstacle) => {
    if (Math.hypot(point.x - obstacle.x, point.y - obstacle.y) > obstacle.radius) return false
    return !obstacle.holes.some((hole) => Math.hypot(point.x - hole.x, point.y - hole.y) <= hole.radius)
  })
}

function distanceToSegment(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y)
  const projection = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  const closest = { x: start.x + projection * dx, y: start.y + projection * dy }
  return Math.hypot(point.x - closest.x, point.y - closest.y)
}

function evaluateTrajectory(expression: string, playerIndex: number): ShotResult {
  const { mode, body } = equationParts(expression)
  const normalizedBody = mode === 'second' ? body.replace(/y'/g, 'yp') : body
  const fn = compileFunction(normalizedBody)
  const soldier = getCurrentSoldier(playerIndex)
  const direction = playerIndex === 0 ? 1 : -1
  const evaluator = mode === 'normal'
    ? (x: number, y: number) => Number(fn.evaluate({ ...mathScope, x, y }))
    : mode === 'first'
      ? (x: number, y: number) => Number(fn.evaluate({ ...mathScope, x, y }))
      : (x: number, y: number, yp?: number) => Number(fn.evaluate({ ...mathScope, x, y, yp, yprime: yp }))
  const points = mode === 'normal'
    ? adaptiveNormalPoints(fn, soldier, direction)
    : adaptiveOdePoints(evaluator, soldier, direction, mode === 'second')
  const hitTargets: HitTarget[] = []
  let impactPoint: Point | undefined
  let impactedObstacles: Obstacle[] = []

  for (let pointIndex = 0; pointIndex < points.length; pointIndex += 1) {
    const point = points[pointIndex]
    const previousPoint = points[Math.max(0, pointIndex - 1)]
    players.forEach((player, targetPlayerIndex) => {
      player.soldiers.forEach((target, targetSoldierIndex) => {
        if (
          target.alive &&
          !(targetPlayerIndex === playerIndex && targetSoldierIndex === player.currentSoldier) &&
          distanceToSegment(target, previousPoint, point) < SOLDIER_HIT_RADIUS
        ) {
          if (!hitTargets.some((hit) => hit.playerIndex === targetPlayerIndex && hit.soldierIndex === targetSoldierIndex)) {
            hitTargets.push({ playerIndex: targetPlayerIndex, soldierIndex: targetSoldierIndex })
          }
        }
      })
    })
    impactedObstacles = isSolidAt(point)
    if (impactedObstacles.length > 0) {
      impactPoint = point
      break
    }
  }
  const impactIndex = impactPoint ? points.findIndex((point) => point === impactPoint) : -1
  return {
    points: impactIndex >= 0 ? points.slice(0, impactIndex + 1) : points,
    hitTargets,
    obstacles: impactedObstacles,
    impactPoint,
  }
}

function aliveSoldiers(playerIndex: number): number {
  return players[playerIndex].soldiers.filter((soldier) => soldier.alive).length
}

function advanceSoldier(playerIndex: number): boolean {
  const player = players[playerIndex]
  for (let offset = 1; offset <= player.soldiers.length; offset += 1) {
    const next = (player.currentSoldier + offset) % player.soldiers.length
    if (player.soldiers[next].alive) {
      player.currentSoldier = next
      return true
    }
  }
  return false
}

function setMessage(nextMessage: string) {
  message = nextMessage
  statusMessage.textContent = message
}

function updateTurnUi() {
  const player = players[activePlayer]
  document.querySelector('#active-name')!.textContent = player.name
  document.querySelector('#turn-number')!.textContent = `${String(activePlayer + 1).padStart(2, '0')} · ${turnTimeRemaining}s`
  document.querySelectorAll('.player-card').forEach((card, index) => {
    const current = players[index]
    card.classList.toggle('active', index === activePlayer)
    card.querySelector('.player-state')!.textContent = index === activePlayer
      ? `SOLDIER ${current.currentSoldier + 1}/${current.soldiers.length}`
      : `${aliveSoldiers(index)} READY`
  })
}

function beginTurn() {
  turnStartedAt = Date.now()
  turnTimeRemaining = TURN_TIME
  updateTurnUi()
  updateAngleUi()
}

function passTurn(reason = 'Time is up. Turn passed.') {
  if (isAnimating || !gameOver.hidden) return
  advanceSoldier(activePlayer)
  activePlayer = (activePlayer + 1) % PLAYER_COUNT
  beginTurn()
  setMessage(reason)
  draw()
}

function matchWinner(): number | undefined {
  const firstAlive = aliveSoldiers(0) > 0
  const secondAlive = aliveSoldiers(1) > 0
  if (!firstAlive && secondAlive) return 1
  if (!secondAlive && firstAlive) return 0
  return undefined
}

function resetMatch() {
  animationToken += 1
  isAnimating = false
  randomizeObstacles()
  randomizePlayers()
  activePlayer = 0
  lastTrajectory = []
  trajectoryColor = players[0].color
  error.textContent = ''
  gameOver.hidden = true
  beginTurn()
  setMessage('Write a function, then fire.')
  draw()
}

function animateTrajectory(points: Point[], color: string, onComplete: () => void) {
  const token = ++animationToken
  isAnimating = true
  trajectoryColor = color
  lastTrajectory = []
  let visiblePoints = 0
  const increment = Math.max(8, Math.ceil(points.length / 75))

  const renderFrame = () => {
    if (token !== animationToken) return
    visiblePoints = Math.min(visiblePoints + increment, points.length)
    lastTrajectory = points.slice(0, visiblePoints)
    draw()
    if (visiblePoints < points.length) {
      requestAnimationFrame(renderFrame)
      return
    }
    isAnimating = false
    onComplete()
  }
  requestAnimationFrame(renderFrame)
}

function applyImpact(shot: ShotResult, shooterName: string) {
  shot.hitTargets.forEach(({ playerIndex, soldierIndex }) => {
    players[playerIndex].soldiers[soldierIndex].alive = false
  })
  if (shot.obstacles.length > 0 && shot.impactPoint) {
    const impactPoint = shot.impactPoint
    let deepestCrater = 0
    shot.obstacles.forEach((obstacle) => {
      const existing = obstacle.holes.find((hole) => Math.hypot(hole.x - impactPoint.x, hole.y - impactPoint.y) < EXPLOSION_RADIUS)
      if (existing) {
        existing.radius = Math.min(existing.radius + EXPLOSION_RADIUS * 0.45, obstacle.radius * 0.95)
        existing.depth += 1
        deepestCrater = Math.max(deepestCrater, existing.depth)
      } else {
        obstacle.holes.push({ x: impactPoint.x, y: impactPoint.y, radius: EXPLOSION_RADIUS, depth: 1 })
        deepestCrater = Math.max(deepestCrater, 1)
      }
    })
    setMessage(shot.obstacles.length > 1
      ? `Impact damaged ${shot.obstacles.length} overlapping rocks.`
      : deepestCrater > 1
        ? `Crater deepened. ${deepestCrater} shots in this spot.`
        : 'Impact carved a new crater. Hit the same spot again.')
  } else if (shot.hitTargets.length > 0) {
    setMessage(`${shooterName} hit ${shot.hitTargets.length} soldier${shot.hitTargets.length === 1 ? '' : 's'}.`)
  } else {
    setMessage('No impact. The wind-up passes to the other side.')
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  if (!gameOver.hidden || isAnimating) return
  error.textContent = ''
  const expression = functionInput.value.trim()
  if (!expression) {
    error.textContent = 'Enter a function before firing.'
    return
  }
  try {
    const shooterIndex = activePlayer
    const shooter = players[shooterIndex]
    rememberFunction(expression)
    const shot = evaluateTrajectory(expression, shooterIndex)
    if (shot.points.length < 2) throw new Error('That curve leaves the battlefield immediately.')
    rememberFunction(expression)
    lastTrajectory = []
    draw()
    animateTrajectory(shot.points, shooter.color, () => {
      applyImpact(shot, shooter.name)
      const winner = matchWinner()
      if (winner !== undefined) {
        winnerName.textContent = `${players[winner].name} WINS`
        gameOver.hidden = false
        setMessage(`${players[winner].name} controls the battlefield.`)
      } else {
        activePlayer = (activePlayer + 1) % PLAYER_COUNT
        advanceSoldier(activePlayer)
        beginTurn()
      }
      draw()
    })
  } catch (caught) {
    error.textContent = caught instanceof Error ? caught.message : 'Could not evaluate that function.'
  }
})

document.querySelectorAll<HTMLButtonElement>('[data-function]').forEach((button) => {
  button.addEventListener('click', () => {
    functionInput.value = button.dataset.function ?? ''
    functionInput.focus()
  })
})

window.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  if (isAnimating || !gameOver.hidden) return
  const soldier = getCurrentSoldier()
  soldier.angle = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, soldier.angle + (event.key === 'ArrowUp' ? 0.05 : -0.05)))
  updateAngleUi()
  setMessage(`Firing angle ${(soldier.angle * 180 / Math.PI).toFixed(0)}°. Use ↑/↓ for y''.`)
  event.preventDefault()
})

angleInput.addEventListener('input', () => {
  getCurrentSoldier().angle = Number(angleInput.value) * Math.PI / 180
  updateAngleUi()
})

resetButton.addEventListener('click', resetMatch)
playAgain.addEventListener('click', resetMatch)

turnTimer = window.setInterval(() => {
  if (isAnimating || !gameOver.hidden) return
  turnTimeRemaining = Math.max(0, TURN_TIME - Math.floor((Date.now() - turnStartedAt) / 1000))
  if (turnTimeRemaining === 0) passTurn()
  updateTurnUi()
}, 250)

randomizeObstacles()
randomizePlayers()
beginTurn()
renderFunctionHistory()
draw()

void turnTimer
