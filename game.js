'use strict'
const $ = id => document.getElementById(id)
const ink = $('ink'), dialog = $('popup')
const STORAGE_KEY = 'maze_of_light_records_v3'
const RANK_ORDER = { 'B': 1, 'A': 2, 'S': 3, 'S+': 4 }

const state = {
  level: 0,
  round: 1,
  mode: 'home',
  sound: true,
  fog: false,
  elapsed: 0,
  since: null,
  answer: false,
  hint: false,
  help: false,
  running: false,
  lastBlockedReason: null,
  monsterWarning: null
}

let board, player, view, pointer, rafId = null

// ---- Persistent Adventure Records ----
function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  return {}
}
function saveRecords(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {}
}
let records = loadRecords()

// ---- Icons & Global Controls ----
document.querySelectorAll('[data-icon]').forEach(el => {
  el.innerHTML = Art.icon(el.dataset.icon)
})
function toggleIcon(id, icon, label) {
  $(id).innerHTML = Art.icon(icon)
  $(id).setAttribute('aria-label', label)
  $(id).title = label
}

toggleIcon('sound', 'sound', '关闭音效')
$('sound').onclick = () => {
  state.sound = !state.sound
  Art.sfx.enabled = state.sound
  toggleIcon('sound', state.sound ? 'sound' : 'mute', state.sound ? '关闭音效' : '开启音效')
  if (state.sound) Art.sfx.click(660)
}

$('full').hidden = !document.fullscreenEnabled
toggleIcon('full', 'full', '全屏')
document.onfullscreenchange = () =>
  toggleIcon('full', document.fullscreenElement ? 'exit' : 'full', document.fullscreenElement ? '退出全屏' : '全屏')
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { $('full').hidden = true }
}

function syncFogUI() {
  $('fogHome').setAttribute('aria-pressed', state.fog)
  $('fogHomeLabel').textContent = state.fog ? '开启' : '关闭'
  $('fogToggle').setAttribute('aria-pressed', state.fog)
  $('fogToggle').title = state.fog ? '关闭星光迷雾' : '开启星光迷雾'
}
function toggleFog() {
  state.fog = !state.fog
  syncFogUI()
  Art.sfx.click(state.fog ? 740 : 460)
  if (state.mode === 'play') paint()
}
$('fogHome').onclick = toggleFog
$('fogToggle').onclick = toggleFog
syncFogUI()

$('missionClose').onclick = () => $('missionCard').classList.add('dismissed')

// ---- Home Difficulty Planet Cards ----
function renderChoiceCards() {
  const container = $('choices')
  container.innerHTML = ''
  Maze.configs.forEach((cfg, i) => {
    const rec = records[i]
    const b = document.createElement('button')
    b.innerHTML =
      (rec ? '<span class="best-badge">' + rec.bestRank + '</span>' : '') +
      Art.planet(i) +
      '<b>' + cfg.name + '</b>' +
      '<small>' + cfg.world + '</small>'
    b.setAttribute('aria-pressed', i === state.level)
    b.onclick = () => { choose(i); Art.sfx.click(390 + i * 90) }
    container.append(b)
  })
}

function choose(level) {
  state.level = level
  $('difficulty').value = level
  Array.from($('choices').children).forEach((b, i) => b.setAttribute('aria-pressed', i === level))
}

Maze.configs.forEach((cfg, i) => {
  $('difficulty').add(new Option(cfg.name, i))
})
renderChoiceCards()
choose(0)

// ---- Modals ----
function modal(title, html, actions) {
  const content = $('content')
  content.innerHTML = '<h3>' + title + '</h3>' + html
  for (const [label, fn] of actions) {
    const b = document.createElement('button')
    b.textContent = label
    b.className = content.querySelector('button') ? 'secondary' : 'primary'
    b.onclick = () => { dialog.close(); fn() }
    content.append(b)
  }
  dialog.showModal()
}

$('rules').onclick = () => modal(
  '冒险指南',
  '<p><b>星空立交浮桥</b><br>按住起点的小英雄，沿金色悬空石桥拖向终点的光能核心（电脑端也支持方向键 / WASD）。浮桥会在星空中上下穿插——沿着当前桥面可以穿行桥底或跨过桥顶！</p>' +
  '<p><b>怪兽伏击与激光开关</b><br>死胡同尽头有宇宙怪兽守卫，遇到后直接原路折返即可（不中断一笔挑战）。中等及以上星域设有激光门，需先踩亮同色六边形能量开关解锁。</p>' +
  '<p><b>星晶与一笔通关</b><br>沿途收集光能星晶可提升评级（最高 S+）。全程不松手、不偏离浮桥、不撞锁门、不撤销不暂停即可达成「一笔通关」！</p>',
  [['出发吧！', () => {}]]
)

$('records').onclick = () => {
  const rows = Maze.configs.map((cfg, i) => {
    const r = records[i]
    const meta = r
      ? '最快 ' + format(r.bestTimeMs) + '<span class="rec-rank">' + r.bestRank + '</span><br>' +
        '通关 ' + r.clears + ' 次 · 一笔 ' + r.oneStrokeClears + ' 次'
      : '尚未探索'
    return '<div class="record-row"><div class="rec-title"><b>' + cfg.name + ' · ' + cfg.world + '</b>' +
      '<small>' + (cfg.gates ? cfg.gates + ' 道激光门 · ' : '') + cfg.monsters + ' 只怪兽守卫</small></div>' +
      '<div class="rec-meta">' + meta + '</div></div>'
  }).join('')
  modal('宇宙冒险档案', '<div class="records-list">' + rows + '</div>', [['返回', () => {}]])
}

// ---- Clock ----
function clock() {
  return state.elapsed + (state.since == null ? 0 : performance.now() - state.since)
}
function format(ms) {
  const sec = Math.floor(ms / 1000)
  return [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':')
}
function stopClock() {
  state.elapsed = clock()
  state.since = null
}
setInterval(() => {
  if (state.since != null) $('time').textContent = format(clock())
}, 150)

// ---- Dynamic Perimeter Flags & Shake ----
function placeFlag(el, nodeId, baseClass) {
  const nd = board.nodes[nodeId]
  const { cols, rows } = board
  const dLeft = nd.x
  const dRight = cols - nd.x
  const dTop = nd.y
  const dBot = rows - nd.y
  const portraitMode = innerWidth < innerHeight
  let side
  if (portraitMode) {
    side = dTop <= dBot ? 'side-top' : 'side-bottom'
  } else {
    const min = Math.min(dLeft, dRight, dTop, dBot)
    if (min === dLeft) side = 'side-left'
    else if (min === dRight) side = 'side-right'
    else if (min === dTop) side = 'side-top'
    else side = 'side-bottom'
  }
  el.className = baseClass + ' ' + side
  if (side === 'side-left' || side === 'side-right') {
    el.style.top = (nd.y / rows) * 100 + '%'
    el.style.left = ''
  } else {
    el.style.left = Math.max(12, Math.min(88, (nd.x / cols) * 100)) + '%'
    el.style.top = ''
  }
}

function positionFlags() {
  placeFlag($('startFlag'), board.start, 'flag')
  placeFlag($('goalFlag'), board.goal, 'flag end')
}

function shakeBoard() {
  const b = $('board')
  b.classList.remove('shake')
  void b.offsetWidth
  b.classList.add('shake')
  if (navigator.vibrate) {
    try { navigator.vibrate(18) } catch {}
  }
}

// ---- Magnifying Lens on Narrow Touch Screens ----
function updateLens() {
  const lens = $('lens')
  const rect = ink.getBoundingClientRect()
  const size = rect.width / board.cols
  lens.hidden = !pointer?.touch || size >= 42
  if (lens.hidden) return
  const nd = board.nodes[player.position]
  const left = rect.left + size * nd.x
  const top = rect.top + size * nd.y
  lens.style.left = Math.min(innerWidth - 118, Math.max(8, left - 55)) + 'px'
  lens.style.top = (top > 180 ? top - 170 : top + 60) + 'px'
  const ctx = lens.getContext('2d')
  const width = board.cols * 60, height = board.rows * 60
  ctx.clearRect(0, 0, 240, 240)
  ctx.fillStyle = Art.themes[board.level]?.skyTop || '#0b155c'
  ctx.fillRect(0, 0, 240, 240)
  for (const layer of [$('walls'), ink]) {
    ctx.drawImage(layer, 120 - nd.x * 60, 120 - nd.y * 60, width, height)
  }
}

// ---- Contextual Guidance ----
function guide({ blocked = false, missed = false } = {}) {
  const target = $('target')
  const gateBlocked = state.lastBlockedReason === 'gate'
  let message = '按住小英雄沿星空浮桥拖向终点（可穿行立交桥底）'
  if (missed) message = '按住小英雄拖动，或用方向键 / WASD 移动'
  else if (gateBlocked) message = '激光门已锁定！先踩亮同色能量开关'
  else if (blocked) message = '偏离浮桥！移回小英雄身上继续'
  else if (state.monsterWarning) message = state.monsterWarning + '（原路折返即可）'
  else if (pointer) {
    const lockedLeft = board.gates.length - player.unlockedCount
    message = lockedLeft > 0 ? '先找到发光开关解锁激光门，再冲向光能核心' : '沿着浮桥前进，可穿行立交桥底'
  } else if (player.steps) message = '再次按住小英雄，继续探索星桥'

  if ($('instruction').textContent !== message) $('instruction').textContent = message
  $('guide').classList.toggle('attention', missed || blocked || gateBlocked || !!state.monsterWarning)
  ink.classList.toggle('dragging', !!pointer)

  target.hidden = state.mode !== 'play' || (!!pointer && !blocked)
  if (target.hidden) return
  const nd = board.nodes[player.position]
  target.style.width = 100 / board.cols + '%'
  target.style.left = (nd.x / board.cols) * 100 + '%'
  target.style.top = (nd.y / board.rows) * 100 + '%'

  const gesture = $('gesture')
  gesture.toggleAttribute('hidden', !!pointer || !!player.steps || state.hint || state.answer)
  if (missed) {
    for (const animation of gesture.getAnimations()) animation.currentTime = 0
  }
  const firstId = board.links[board.start]?.[0] ?? board.start
  const startNode = board.nodes[board.start], firstNode = board.nodes[firstId]
  const pxScale = ink.clientWidth / board.cols
  gesture.style.setProperty('--dx', (firstNode.x - startNode.x) * pxScale * 0.8 + 'px')
  gesture.style.setProperty('--dy', (firstNode.y - startNode.y) * pxScale * 0.8 + 'px')
}

// ---- Render Loop & HUD Paint ----
function stopLoop() {
  if (rafId != null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}
function startLoop() {
  if (rafId != null) return
  const frame = now => {
    if (state.mode !== 'play' && state.mode !== 'won') {
      rafId = null
      return
    }
    if (view) {
      view.draw(state.answer, state.hint, state.fog, now)
      if (pointer?.touch) updateLens()
    }
    rafId = requestAnimationFrame(frame)
  }
  rafId = requestAnimationFrame(frame)
}

function paint(missed = false) {
  if (!view || !player) return
  view.draw(state.answer, state.hint, state.fog, performance.now())
  $('steps').textContent = player.steps
  $('crystals').textContent = player.collected.size + '/' + board.crystals.length

  const gatesWrap = $('gatesWrap')
  if (board.gates.length) {
    gatesWrap.hidden = false
    const allOpen = player.unlockedCount === board.gates.length
    gatesWrap.classList.toggle('all-open', allOpen)
    gatesWrap.querySelector('i').innerHTML = Art.icon(allOpen ? 'unlock' : 'lock')
    $('gates').textContent = player.unlockedCount + '/' + board.gates.length
  } else {
    gatesWrap.hidden = true
  }

  updateLens()
  const blocked = !!(pointer && pointer.blocked)
  guide({ blocked, missed })
  $('stroke').classList.toggle('blocked', blocked)
  $('stroke').textContent = blocked
    ? (state.lastBlockedReason === 'gate' ? '激光阻挡' : '回到英雄处')
    : player.oneStroke ? '✦ 一笔挑战' : '普通闯关'
  $('undo').disabled = !player.steps
  $('answer').setAttribute('aria-pressed', state.answer)
  $('answer').querySelector('span').textContent = state.answer ? '隐藏' : '答案'
}

function resize() {
  if (state.mode === 'home' || !view) return
  view.resize()
  positionFlags()
  paint()
}
new ResizeObserver(resize).observe($('arena'))

// ---- Game Lifecycle ----
function reset() {
  pointer = null
  $('lens').hidden = true
  Object.assign(state, {
    mode: 'play',
    elapsed: 0,
    since: null,
    answer: false,
    hint: false,
    help: false,
    lastBlockedReason: null,
    monsterWarning: null
  })
  player = Maze.journey(board)
  view = renderer(board, player)
  $('time').textContent = '00:00'
  resize()
  startLoop()
}

function start(level = state.level, round = 1) {
  choose(level)
  state.round = round
  const cfg = Maze.configs[level]
  $('level').textContent = '第 ' + round + ' 关 · ' + cfg.world
  $('missionTitle').textContent = cfg.world
  $('missionText').textContent = cfg.mission
  $('missionCard').classList.remove('dismissed')
  document.body.classList.add('playing')
  $('home').hidden = true
  $('play').hidden = false
  board = Maze.generate(level, innerWidth < innerHeight)
  reset()
  Art.sfx.start()
}

function home() {
  pointer = null
  stopLoop()
  $('lens').hidden = true
  stopClock()
  state.mode = 'home'
  document.body.classList.remove('playing')
  $('play').hidden = true
  $('home').hidden = false
  renderChoiceCards()
  choose(state.level)
}

$('start').onclick = () => start()
$('back').onclick = home
$('reset').onclick = () => { reset(); Art.sfx.click(420) }
$('shuffle').onclick = () => start(state.level, state.round)
$('difficulty').onchange = e => start(+e.target.value)
$('undo').onclick = () => {
  if (player.undo()) {
    state.hint = false
    state.lastBlockedReason = null
    state.monsterWarning = null
    view.snapHero()
    Art.sfx.click(340)
    paint()
  }
}
$('hint').onclick = () => {
  state.hint = state.help = true
  paint()
  Art.sfx.hint()
}
$('answer').onclick = () => {
  state.answer = !state.answer
  state.help = true
  Art.sfx.click(state.answer ? 620 : 440)
  paint()
}

function resume() {
  state.mode = 'play'
  if (state.running) state.since = performance.now()
  guide()
  startLoop()
}

function pause() {
  if (state.mode !== 'play') return
  state.running = state.since != null
  if (state.running) player.interrupt()
  pointer = null
  stopLoop()
  $('lens').hidden = true
  stopClock()
  state.mode = 'paused'
  paint()
  modal(
    '冒险暂停',
    '<p style="text-align:center">第 ' + state.round + ' 关 · ' + Maze.configs[state.level].world + '（' + Maze.levels[state.level] + '）· ' + format(clock()) + '</p>',
    [['继续冒险', resume], ['重新开始', reset], ['返回首页', home]]
  )
}
$('pause').onclick = pause
document.onvisibilitychange = () => { if (document.hidden) pause() }
dialog.oncancel = e => {
  if (state.mode === 'won') e.preventDefault()
  if (state.mode === 'paused') resume()
}

// ---- Grade, Victory & Persistence ----
function evaluateScore() {
  const timeMs = Math.max(100, clock())
  const efficiency = Math.min(100, Math.round((board.optimalSteps / Math.max(1, player.steps)) * 100))
  const allCrystals = board.crystals.length > 0 && player.collected.size === board.crystals.length
  let stars = 1
  if (allCrystals || efficiency >= 75 || player.oneStroke) stars = 2
  if (!state.help && ((player.oneStroke && (allCrystals || state.fog || efficiency >= 85)) || (allCrystals && efficiency >= 85))) {
    stars = 3
  }
  let rank = 'B'
  if (!state.help && player.oneStroke && (allCrystals || state.fog)) rank = 'S+'
  else if (!state.help && (player.oneStroke || efficiency >= 85 || allCrystals)) rank = 'S'
  else if (!state.help || efficiency >= 65) rank = 'A'

  const prev = records[state.level]
  const isNewBest = !prev || timeMs < prev.bestTimeMs || RANK_ORDER[rank] > RANK_ORDER[prev.bestRank]
  records[state.level] = {
    bestTimeMs: prev ? Math.min(prev.bestTimeMs, timeMs) : timeMs,
    bestRank: prev && RANK_ORDER[prev.bestRank] > RANK_ORDER[rank] ? prev.bestRank : rank,
    clears: (prev?.clears || 0) + 1,
    oneStrokeClears: (prev?.oneStrokeClears || 0) + (player.oneStroke ? 1 : 0),
    fogClears: (prev?.fogClears || 0) + (state.fog ? 1 : 0)
  }
  saveRecords(records)
  return { timeMs, efficiency, allCrystals, stars, rank, isNewBest }
}

function win() {
  stopClock()
  pointer = null
  $('lens').hidden = true
  state.mode = 'won'
  $('time').textContent = format(clock())
  view.fxWin()
  Art.sfx.win()

  const { timeMs, efficiency, allCrystals, stars, rank, isNewBest } = evaluateScore()
  const rankClass = rank === 'S+' ? 'rank-Splus' : 'rank-' + rank
  const starHtml = [1, 2, 3].map(n => n <= stars ? '★' : '<span class="dim">★</span>').join('')

  const chips = []
  if (player.oneStroke) chips.push('<span class="chip gold">★ 一笔通关</span>')
  if (allCrystals) chips.push('<span class="chip cyan">✦ 全星晶收集</span>')
  if (state.fog) chips.push('<span class="chip">☾ 星光迷雾征服</span>')
  if (isNewBest) chips.push('<span class="chip gold">🏆 新纪录</span>')
  if (state.help) chips.push('<span class="chip">使用辅助</span>')

  const score = [
    ['用时', format(timeMs) + '.' + Math.floor((timeMs % 1000) / 100)],
    ['步数', player.steps + ' 步'],
    ['路程', player.distance + ' 米'],
    ['星晶', player.collected.size + '/' + board.crystals.length],
    ['路线效率', efficiency + '%'],
    ['立交穿插', board.crossings + ' 处']
  ]

  const actions = [['下一关 · 继续冒险', () => start(state.level, state.round + 1)]]
  if (state.level < Maze.configs.length - 1) {
    const nextCfg = Maze.configs[state.level + 1]
    actions.push(['挑战更高难度 · ' + nextCfg.name + '（' + nextCfg.world + '）', () => start(state.level + 1, state.round + 1)])
  }
  actions.push(['重玩本关', reset], ['返回首页', home])

  modal(
    '恭喜通关！',
    '<div class="win-banner">' +
      '<div class="rank-seal ' + rankClass + '">' + rank + '</div>' +
      '<div class="win-summary"><div class="stars-row">' + starHtml + '</div>' +
      '<div class="result">' + (player.oneStroke ? '光之英雄 · 一笔突破！' : '成功夺回光能核心！') + '</div></div>' +
    '</div>' +
    (chips.length ? '<div class="chips">' + chips.join('') + '</div>' : '') +
    '<dl>' + score.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') + '</dl>' +
    '<div class="sub-note">' + Maze.configs[state.level].world + ' · 最短路线 ' + board.optimalSteps + ' 步 · 偏离 ' + player.bumps + ' 次</div>',
    actions
  )

  for (let i = 0; i < 60; i++) {
    const piece = document.createElement('i')
    piece.className = 'confetti'
    piece.style.cssText = 'left:' + Math.random() * 94 + '%;--color:' +
      ['#fb4320', '#ffca19', '#1bd9ca', '#e88cfa'][i % 4] +
      ';animation-delay:' + Math.random() * 0.7 + 's'
    piece.onanimationend = () => piece.remove()
    $('content').append(piece)
  }
}

// ---- Shared Movement Step Handler ----
function applyMove(nextNodeId) {
  const prev = player.position
  const res = player.move(nextNodeId)
  if (!res.ok) {
    state.lastBlockedReason = res.reason
    view.fxBump(prev, nextNodeId, res.reason === 'gate')
    shakeBoard()
    if (res.reason === 'gate') Art.sfx.locked()
    else Art.sfx.bump()
    return false
  }
  state.lastBlockedReason = null
  state.hint = false
  // Auto-dismiss mission card once player starts exploring so board view is 100% open.
  if (player.steps >= 2) $('missionCard').classList.add('dismissed')

  if (res.unlockedGate) {
    state.monsterWarning = null
    view.fxUnlock(res.unlockedGate)
    Art.sfx.unlock()
  } else if (res.monster) {
    state.monsterWarning = res.monster.taunt
    view.fxMonster(res.monster)
    shakeBoard()
    Art.sfx.roar()
  } else if (res.pickedCrystal) {
    state.monsterWarning = null
    view.fxCrystal(player.position)
    Art.sfx.crystal(player.collected.size)
  } else {
    state.monsterWarning = null
    Art.sfx.step(player.steps)
  }
  if (res.won) {
    win()
    return 'won'
  }
  return true
}

// ---- Graph-Edge Projection Drag / Touch Engine (Supports Over-Under Sky-Bridges!) ----
function locationOnBoard(e) {
  const rect = ink.getBoundingClientRect()
  return {
    x: ((e.clientX - rect.left) * board.cols) / rect.width,
    y: ((e.clientY - rect.top) * board.rows) / rect.height
  }
}

function distPointToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay
  const l2 = dx * dx + dy * dy
  if (l2 < 1e-6) return { dist: Math.hypot(px - ax, py - ay), t: 0 }
  const rawT = ((px - ax) * dx + (py - ay) * dy) / l2
  const t = Math.max(0, Math.min(1, rawT))
  return { dist: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t, rawT }
}

ink.onpointerdown = e => {
  if (pointer || state.mode !== 'play' || e.button !== 0) return
  const pos = locationOnBoard(e)
  const cur = board.nodes[player.position]
  if (Math.hypot(pos.x - cur.x, pos.y - cur.y) > 0.65) {
    guide({ missed: true })
    return
  }
  ink.setPointerCapture(e.pointerId)
  state.lastBlockedReason = null
  pointer = { id: e.pointerId, pos, touch: e.pointerType === 'touch', moved: false, blocked: false }
  guide()
  updateLens()
  state.since ??= performance.now()
}

function trace(to) {
  pointer.pos = to
  if (pointer.blocked) {
    const cur = board.nodes[player.position]
    if (Math.hypot(to.x - cur.x, to.y - cur.y) <= 0.56) {
      pointer.blocked = false
      state.lastBlockedReason = null
    }
    return
  }

  for (let iter = 0; iter < 8; iter++) {
    const curId = player.position
    const cur = board.nodes[curId]
    const adj = board.links[curId] || []

    let bestId = -1
    let bestPerp = Infinity
    let minBridgeDist = Math.hypot(to.x - cur.x, to.y - cur.y)
    let lockedHitId = -1

    for (const nid of adj) {
      const nb = board.nodes[nid]
      const { dist, rawT } = distPointToSeg(to.x, to.y, cur.x, cur.y, nb.x, nb.y)
      if (dist < minBridgeDist) minBridgeDist = dist
      const gate = board.gateByEdge.get(Maze.edgeKey(curId, nid))
      const isLocked = gate && !(player.unlockedMask & gate.bit)

      if (isLocked && rawT >= 0.36 && dist <= 0.48) {
        lockedHitId = nid
      } else if (!isLocked && rawT >= 0.52 && dist <= 0.58 && dist < bestPerp) {
        bestPerp = dist
        bestId = nid
      }
    }

    if (bestId !== -1) {
      pointer.moved = true
      const moved = applyMove(bestId)
      if (moved !== true) {
        if (moved === false && pointer) pointer.blocked = true
        return
      }
      continue
    }

    if (lockedHitId !== -1) {
      pointer.moved = true
      applyMove(lockedHitId)
      if (pointer) pointer.blocked = true
      return
    }

    // Off-bridge detection: straying into deep space interrupts one-stroke!
    if (minBridgeDist > 0.68) {
      pointer.moved = true
      pointer.blocked = true
      state.lastBlockedReason = 'wall'
      player.bump()
      view.fxBump(curId, -1, false)
      shakeBoard()
      Art.sfx.bump()
    }
    break
  }
}

function drag(e) {
  if (pointer?.id !== e.pointerId) return
  const beforeSteps = player.steps
  const wasBlocked = pointer.blocked
  for (const sample of e.getCoalescedEvents?.() || []) {
    trace(locationOnBoard(sample))
    if (!pointer) break
  }
  if (pointer) trace(locationOnBoard(e))
  const nowBlocked = pointer ? pointer.blocked : false
  if (beforeSteps !== player.steps || wasBlocked !== nowBlocked) {
    paint()
  }
}

ink.onpointermove = e => {
  if (pointer) drag(e)
  else if (e.pointerType === 'mouse' && state.mode === 'play') {
    const pos = locationOnBoard(e)
    const cur = board.nodes[player.position]
    ink.classList.toggle('ready', Math.hypot(pos.x - cur.x, pos.y - cur.y) <= 0.65)
  }
}

function release(e) {
  if (pointer?.id !== e.pointerId) return
  if (e.type === 'pointerup') drag(e)
  if (!pointer) return
  const tapped = e.type === 'pointerup' && !pointer.moved
  pointer = null
  $('lens').hidden = true
  player.interrupt()
  paint(tapped)
}
ink.onpointerup = ink.onpointercancel = ink.onlostpointercapture = release
ink.oncontextmenu = e => e.preventDefault()

// ---- Keyboard Controls (Arrows / WASD over Curved Sky-Bridges + Shortcuts) ----
document.onkeydown = e => {
  if (e.key === 'Escape' && !dialog.open && state.mode === 'play') {
    e.preventDefault(); pause(); return
  }
  if (dialog.open || state.mode !== 'play') return
  const key = e.key.toLowerCase()
  const dirs = {
    arrowup: [0, -1], w: [0, -1],
    arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0],
    arrowright: [1, 0], d: [1, 0]
  }
  if (dirs[key]) {
    e.preventDefault()
    const [ux, uy] = dirs[key]
    const cur = board.nodes[player.position]
    let bestId = -1, bestDot = 0.5
    for (const nid of board.links[cur.id] || []) {
      const nb = board.nodes[nid]
      const dx = nb.x - cur.x, dy = nb.y - cur.y
      const len = Math.hypot(dx, dy) || 1
      const dot = (dx * ux + dy * uy) / len
      if (dot > bestDot) {
        bestDot = dot
        bestId = nid
      }
    }
    state.since ??= performance.now()
    if (bestId !== -1) {
      applyMove(bestId)
    } else {
      state.lastBlockedReason = 'wall'
      player.bump()
      view.fxBump(cur.id, -1, false)
      shakeBoard()
      Art.sfx.bump()
    }
    if (state.mode === 'play') paint()
    return
  }
  if (key === 'z') { e.preventDefault(); $('undo').click() }
  else if (key === 'r') { e.preventDefault(); $('reset').click() }
  else if (key === 'h') { e.preventDefault(); $('hint').click() }
  else if (key === 'f') { e.preventDefault(); toggleFog() }
}
