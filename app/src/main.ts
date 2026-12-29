import './style.css'
import { compile } from 'mathjs'

type Player = {
  name: string
  color: string
  x: number
  y: number
  alive: boolean
}

type Point = { x: number; y: number }
type Crater = { x: number; y: number; radius: number; depth: number }
type Obstacle = { id: number; x: number; y: number; radius: number; holes: Crater[] }
type ShotResult = { points: Point[]; hitPlayer: boolean; obstacles?: Obstacle[]; impactPoint?: Point }

const WORLD = { left: -25, right: 25, bottom: -15, top: 15 }
const canvasWidth = 900
const canvasHeight = 520
const players: Player[] = [
  { name: 'ORBIT', color: '#ff8a4c', x: 0, y: 0, alive: true },
  { name: 'VECTOR', color: '#58d6d0', x: 0, y: 0, alive: true },
]
const obstacles: Obstacle[] = []

let activePlayer = 0
let lastTrajectory: Point[] = []
let trajectoryColor = players[0].color
let isAnimating = false
let animationToken = 0
let message = 'Write a function, then fire.'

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

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function randomizePlayers() {
  players[0].x = randomBetween(-21, -10)
  players[0].y = randomBetween(-11, -4)
  players[1].x = randomBetween(10, 21)
  players[1].y = randomBetween(-11, -4)
}

function randomizeObstacles() {
  obstacles.length = 0
  const obstacleCount = Math.floor(randomBetween(3, 6))
  let nextId = 1

  for (let attempt = 0; obstacles.length < obstacleCount && attempt < 80; attempt += 1) {
    const obstacle = {
      id: nextId,
      x: randomBetween(-8.5, 8.5),
      y: randomBetween(-7.5, 2.5),
      radius: randomBetween(1.7, 3.8),
      holes: [],
    }
    obstacles.push(obstacle)
    nextId += 1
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
    const radius = (obstacle.radius / (WORLD.right - WORLD.left)) * canvasWidth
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
      const craterRadius = (hole.radius / (WORLD.right - WORLD.left)) * canvasWidth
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

  players.forEach((player, index) => {
    const screen = toScreen(player)
    ctx.save()
    ctx.globalAlpha = player.alive ? 1 : 0.22
    ctx.fillStyle = player.color
    ctx.shadowColor = player.color
    ctx.shadowBlur = index === activePlayer ? 22 : 10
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
    ctx.fillText(player.name, screen.x, screen.y + 30)
    ctx.restore()
  })
}

function equationParts(expression: string): { mode: 'normal' | 'first' | 'second'; body: string } {
  const trimmed = expression.trim()
  const second = trimmed.match(/^y''\s*=\s*(.+)$/i)
  if (second) return { mode: 'second', body: second[1] }
  const first = trimmed.match(/^y'\s*=\s*(.+)$/i)
  if (first) return { mode: 'first', body: first[1] }
  const normal = trimmed.match(/^y\s*=\s*(.+)$/i)
  return { mode: 'normal', body: normal ? normal[1] : trimmed }
}

const mathScope = {
  ln: Math.log,
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  log10: Math.log10,
  log2: Math.log2,
}

function finite(value: number, message: string): number {
  if (!Number.isFinite(value)) throw new Error(message)
  return value
}

function normalPoints(expression: string, player: Player, direction: number): Point[] {
  const fn = compile(expression)
  const evaluate = (x: number) => Number(fn.evaluate({ ...mathScope, x }))
  const startValue = finite(evaluate(player.x), `The function does not produce a finite value at x = ${player.x.toFixed(2)}.`)
  const points: Point[] = []

  for (let distance = 0; distance <= 42; distance += 0.18) {
    const x = player.x + direction * distance
    const value = Number(fn.evaluate({ ...mathScope, x }))
    if (!Number.isFinite(value)) break
    const point = { x, y: player.y + value - startValue }
    if (point.x < WORLD.left || point.x > WORLD.right || point.y < WORLD.bottom || point.y > WORLD.top) break
    points.push(point)
  }
  return points
}

function firstOrderPoints(expression: string, player: Player, direction: number): Point[] {
  const fn = compile(expression)
  const derivative = (x: number, y: number) => Number(fn.evaluate({ ...mathScope, x, y }))
  const points: Point[] = []
  let x = player.x
  let y = player.y
  const step = direction * 0.18

  for (let index = 0; index < 240; index += 1) {
    if (x < WORLD.left || x > WORLD.right || y < WORLD.bottom || y > WORLD.top) break
    points.push({ x, y })
    const k1 = derivative(x, y)
    const k2 = derivative(x + step / 2, y + step * k1 / 2)
    const k3 = derivative(x + step / 2, y + step * k2 / 2)
    const k4 = derivative(x + step, y + step * k3)
    if (![k1, k2, k3, k4].every(Number.isFinite)) break
    y += step * (k1 + 2 * k2 + 2 * k3 + k4) / 6
    x += step
  }
  return points
}

function secondOrderPoints(expression: string, player: Player, direction: number): Point[] {
  const fn = compile(expression.replace(/y'/g, 'yp'))
  const acceleration = (x: number, y: number, yp: number) => Number(fn.evaluate({ ...mathScope, x, y, yp }))
  const points: Point[] = []
  let x = player.x
  let y = player.y
  let yp = 0
  const step = direction * 0.18

  for (let index = 0; index < 240; index += 1) {
    if (x < WORLD.left || x > WORLD.right || y < WORLD.bottom || y > WORLD.top) break
    points.push({ x, y })
    const k1y = yp
    const k1v = acceleration(x, y, yp)
    const k2y = yp + step * k1v / 2
    const k2v = acceleration(x + step / 2, y + step * k1y / 2, yp + step * k1v / 2)
    const k3y = yp + step * k2v / 2
    const k3v = acceleration(x + step / 2, y + step * k2y / 2, yp + step * k2v / 2)
    const k4y = yp + step * k3v
    const k4v = acceleration(x + step, y + step * k3y, yp + step * k3v)
    if (![k1y, k1v, k2y, k2v, k3y, k3v, k4y, k4v].every(Number.isFinite)) break
    y += step * (k1y + 2 * k2y + 2 * k3y + k4y) / 6
    yp += step * (k1v + 2 * k2v + 2 * k3v + k4v) / 6
    x += step
  }
  return points
}

function evaluateTrajectory(expression: string, player: Player, playerIndex: number): ShotResult {
  const { mode, body } = equationParts(expression)
  const direction = player.x < 0 ? 1 : -1
  const points = mode === 'first'
    ? firstOrderPoints(body, player, direction)
    : mode === 'second'
      ? secondOrderPoints(body, player, direction)
      : normalPoints(body, player, direction)

  for (const point of points) {
    const opponent = players[1 - playerIndex]
    if (opponent.alive && Math.hypot(point.x - opponent.x, point.y - opponent.y) < 1.25) {
      return { points, hitPlayer: true }
    }
    const solidObstacles = obstacles.filter((candidate) =>
      Math.hypot(point.x - candidate.x, point.y - candidate.y) <= candidate.radius &&
      !candidate.holes.some((hole) => Math.hypot(point.x - hole.x, point.y - hole.y) <= hole.radius),
    )
    if (solidObstacles.length > 0) return { points, hitPlayer: false, obstacles: solidObstacles, impactPoint: point }
  }
  return { points, hitPlayer: false }
}

function updateTurnUi() {
  const player = players[activePlayer]
  document.querySelector('#active-name')!.textContent = player.name
  document.querySelector('#turn-number')!.textContent = String(activePlayer + 1).padStart(2, '0')
  document.querySelectorAll('.player-card').forEach((card, index) => {
    card.classList.toggle('active', index === activePlayer)
    card.querySelector('.player-state')!.textContent = index === activePlayer ? 'READY' : 'WAITING'
  })
}

function resetMatch() {
  animationToken += 1
  isAnimating = false
  players.forEach((player) => {
    player.alive = true
  })
  randomizePlayers()
  randomizeObstacles()
  activePlayer = 0
  lastTrajectory = []
  trajectoryColor = players[0].color
  message = 'Write a function, then fire.'
  error.textContent = ''
  statusMessage.textContent = message
  gameOver.hidden = true
  updateTurnUi()
  draw()
}

function animateTrajectory(points: Point[], color: string, onComplete: () => void) {
  const token = ++animationToken
  isAnimating = true
  trajectoryColor = color
  lastTrajectory = []
  let visiblePoints = 0

  const renderFrame = () => {
    if (token !== animationToken) return
    visiblePoints = Math.min(visiblePoints + 3, points.length)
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
    const shot = evaluateTrajectory(expression, shooter, shooterIndex)
    if (shot.points.length < 2) throw new Error('That curve leaves the battlefield immediately.')
    lastTrajectory = []
    draw()
    animateTrajectory(shot.points, shooter.color, () => {
      const opponent = players[1 - shooterIndex]
      if (shot.hitPlayer) {
        opponent.alive = false
        message = `${shooter.name} landed the shot.`
        winnerName.textContent = `${shooter.name} WINS`
        gameOver.hidden = false
      } else if (shot.obstacles && shot.obstacles.length > 0) {
        const impactPoint = shot.impactPoint!
        let deepestCrater = 0
        shot.obstacles.forEach((obstacle) => {
          const existingCrater = obstacle.holes.find((hole) =>
            Math.hypot(hole.x - impactPoint.x, hole.y - impactPoint.y) < 1.1,
          )
          if (existingCrater) {
            existingCrater.radius = Math.min(existingCrater.radius + 0.72, 3.4)
            existingCrater.depth += 1
            deepestCrater = Math.max(deepestCrater, existingCrater.depth)
          } else {
            obstacle.holes.push({ x: impactPoint.x, y: impactPoint.y, radius: 0.78, depth: 1 })
            deepestCrater = Math.max(deepestCrater, 1)
          }
        })
        message = shot.obstacles.length > 1
          ? `Impact damaged ${shot.obstacles.length} overlapping rocks.`
          : deepestCrater > 1
            ? `Crater deepened. ${deepestCrater} shots in this spot.`
            : 'Impact carved a new crater. Hit the same spot again.'
      } else {
        message = 'No impact. The wind-up passes to the other side.'
      }
      statusMessage.textContent = message
      if (!shot.hitPlayer) {
        activePlayer = 1 - activePlayer
        updateTurnUi()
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

resetButton.addEventListener('click', resetMatch)
playAgain.addEventListener('click', resetMatch)

randomizePlayers()
randomizeObstacles()
updateTurnUi()
draw()
