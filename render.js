'use strict'
function renderer(board, player) {
  const { cols, rows, start, goal, nodes, links, landmarks, monsters } = board
  const theme = Art.themes[board.level] || Art.themes[0]
  const base = document.querySelector('#walls')
  const ink = document.querySelector('#ink')
  const box = ink.parentNode
  const ctx = ink.getContext('2d')

  // Offscreen layers: overpassCanvas for true 3D over-under occlusion, fogCanvas for Starlight Fog.
  const overpassCanvas = document.createElement('canvas')
  const overpassCtx = overpassCanvas.getContext('2d')
  const fogCanvas = document.createElement('canvas')
  const fogCtx = fogCanvas.getContext('2d')

  const BRIDGE_W = 0.43
  const CLIFF_DY = 0.17
  const point = id => {
    const nd = nodes[id]
    return [nd.x, nd.y]
  }
  const midPt = (a, b) => {
    const na = nodes[a], nb = nodes[b]
    return [(na.x + nb.x) / 2, (na.y + nb.y) / 2]
  }

  const gateColors = {
    cyan: { main: '#1ce8ff', glow: '#00b7ff', dark: '#0a5e8c', light: '#d6fbff' },
    magenta: { main: '#ff4fb0', glow: '#ff1f8a', dark: '#8c1053', light: '#ffd9ef' }
  }

  function mulberry32(seed) {
    let a = seed >>> 0
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const boardSeed = (board.level + 1) * 9973 + start * 37 + goal * 131 + cols * 19 + board.crossings * 7

  const [initX, initY] = point(player.position)
  const heroVis = {
    x: initX,
    y: initY,
    dx: 1,
    dy: 0,
    lastPos: player.position
  }
  const particles = []
  const beams = []
  const popups = []
  const monsterRoar = new Map() // cell -> remaining shake seconds
  let cellPx = 40
  let lastTime = performance.now()

  function spawnBurst(x, y, colors, count = 14, speed = 2.5, life = 0.55) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45
      const sp = speed * (0.45 + Math.random() * 0.8)
      particles.push({
        x, y,
        vx: Math.cos(angle) * sp,
        vy: Math.sin(angle) * sp,
        r: 0.055 + Math.random() * 0.085,
        color: colors[i % colors.length],
        life,
        maxLife: life,
        star: i % 3 === 0
      })
    }
  }

  function fxCrystal(cellId) {
    const [x, y] = point(cellId)
    spawnBurst(x, y, ['#ffe848', '#52f2ff', '#ffffff', '#ff9d2e'], 18, 2.8, 0.65)
    popups.push({ x, y: y - 0.25, text: '+★', color: '#ffdf38', life: 0.9, maxLife: 0.9 })
  }

  function fxUnlock(gate) {
    const [sx, sy] = point(gate.switchCell)
    const [gx, gy] = midPt(gate.a, gate.b)
    const pal = gateColors[gate.color] || gateColors.cyan
    spawnBurst(sx, sy, [pal.main, pal.light, '#ffe44c'], 16, 2.5, 0.55)
    beams.push({ sx, sy, gx, gy, color: pal.main, light: pal.light, t: 0, dur: 0.42, burstDone: false })
    popups.push({ x: gx, y: gy - 0.25, text: 'OPEN!', color: pal.main, life: 1.0, maxLife: 1.0 })
  }

  function fxMonster(monster) {
    const [x, y] = point(monster.cell)
    monsterRoar.set(monster.cell, 0.65)
    spawnBurst(x, y - 0.1, ['#ff5c28', '#ffdf42', '#ff4fa8'], 14, 2.2, 0.5)
    popups.push({ x, y: y - 0.48, text: '吼!!', color: '#ff7038', life: 0.95, maxLife: 0.95 })
  }

  function fxBump(fromCell, toCell, locked = false) {
    const [ax, ay] = point(fromCell)
    const [bx, by] = toCell >= 0 && nodes[toCell] ? point(toCell) : [ax, ay]
    const mx = (ax + bx) / 2, my = (ay + by) / 2
    const colsArr = locked ? ['#ff4fb0', '#1ce8ff', '#ffffff'] : ['#ff5126', '#ffd938', '#fff5d1']
    spawnBurst(mx, my, colsArr, 10, 2.0, 0.36)
    if (locked) popups.push({ x: mx, y: my - 0.2, text: '🔒', color: '#ff529a', life: 0.75, maxLife: 0.75 })
  }

  function fxWin() {
    const [gx, gy] = point(goal)
    spawnBurst(gx, gy, ['#ffda24', '#ff5428', '#33e6d6', '#ff64c8', '#ffffff'], 34, 3.8, 1.15)
    for (let i = 0; i < 5; i++) {
      const rx = 1 + Math.random() * (cols - 2)
      const ry = 1 + Math.random() * (rows - 2)
      spawnBurst(rx, ry, ['#ffde33', '#ff572c', '#3ae8d6', '#e07cff'], 18, 2.9, 0.95)
    }
  }

  function snapHero() {
    const [x, y] = point(player.position)
    heroVis.x = x
    heroVis.y = y
    heroVis.lastPos = player.position
  }

  // ---- Helper Geometry ----
  function drawStarShape(c, x, y, r1, r2, pts = 4) {
    c.beginPath()
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 ? r2 : r1
      const a = (i * Math.PI) / pts - Math.PI / 2
      if (i === 0) c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      else c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    }
    c.closePath()
  }

  // ---- 1. Cosmic Nebula Picture-Book Sky Backdrop ----
  function drawCosmicSky(c, rng) {
    const sky = c.createLinearGradient(0, 0, cols * 0.4, rows)
    sky.addColorStop(0, theme.skyTop)
    sky.addColorStop(0.52, theme.skyMid)
    sky.addColorStop(1, theme.skyBot)
    c.fillStyle = sky
    c.fillRect(0, 0, cols, rows)

    // Lush glowing nebula clouds (magenta, cyan, violet bursts like vintage space maze spreads!)
    const nebulae = [
      [cols * 0.16, rows * 0.22, Math.max(cols, rows) * 0.36, theme.nebulaA],
      [cols * 0.52, rows * 0.58, Math.max(cols, rows) * 0.42, theme.nebulaB],
      [cols * 0.84, rows * 0.28, Math.max(cols, rows) * 0.34, theme.nebulaC],
      [cols * 0.32, rows * 0.82, Math.max(cols, rows) * 0.32, theme.nebulaB],
      [cols * 0.76, rows * 0.76, Math.max(cols, rows) * 0.30, theme.nebulaA]
    ]
    for (const [nx, ny, nr, col] of nebulae) {
      const g = c.createRadialGradient(nx, ny, 0.1, nx, ny, nr)
      g.addColorStop(0, col)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = g
      c.fillRect(0, 0, cols, rows)
    }

    // Crisp scattered cosmic stars & sparkling 4-point starbursts
    const starCount = Math.min(340, cols * rows * 4)
    for (let i = 0; i < starCount; i++) {
      const sx = rng() * cols, sy = rng() * rows
      const kind = rng()
      if (kind > 0.91) {
        // Bright 4-point retro star sparkle
        const r = 0.08 + rng() * 0.10
        c.fillStyle = i % 2 ? '#fff8cc' : '#8ef6ff'
        drawStarShape(c, sx, sy, r, r * 0.22, 4)
        c.fill()
      } else {
        const r = 0.015 + rng() * 0.036
        c.fillStyle = kind > 0.7 ? '#ffe899' : kind > 0.4 ? '#ffffff' : '#82d8ff'
        c.globalAlpha = 0.45 + rng() * 0.55
        c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill()
      }
    }
    c.globalAlpha = 1

    // Diagonal shooting stars
    for (let i = 0; i < 3; i++) {
      const sx = rng() * cols * 0.8 + cols * 0.1
      const sy = rng() * rows * 0.45 + rows * 0.05
      const len = 0.8 + rng() * 0.9
      const grad = c.createLinearGradient(sx, sy, sx + len, sy - len * 0.45)
      grad.addColorStop(0, 'rgba(255,248,196,0.95)')
      grad.addColorStop(1, 'rgba(255,248,196,0)')
      c.strokeStyle = grad
      c.lineWidth = 0.032
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + len, sy - len * 0.45); c.stroke()
      c.fillStyle = '#fff9d1'
      drawStarShape(c, sx, sy, 0.085, 0.025, 4); c.fill()
    }
  }

  // ---- 2. Floating Sci-Fi Landmarks in Cosmic Voids ----
  function drawLandmark(c, lm) {
    const cx = lm.x + lm.w / 2, cy = lm.y + lm.h / 2
    const s = Math.min(lm.w, lm.h) * 0.46
    c.save()
    c.translate(cx, cy)
    c.strokeStyle = '#181030'
    c.lineWidth = 0.048

    if (lm.kind === 'base') {
      // Moon Energy Colony Base floating on a rocky crater asteroid (like bottom-left of reference!)
      c.fillStyle = '#733e1c'
      c.beginPath()
      c.moveTo(-s * 1.15, s * 0.35)
      c.quadraticCurveTo(0, s * 1.05, s * 1.15, s * 0.35)
      c.closePath(); c.fill(); c.stroke()
      c.fillStyle = '#f2be62'
      c.beginPath()
      c.ellipse(0, s * 0.35, s * 1.12, s * 0.36, 0, 0, Math.PI * 2)
      c.fill(); c.stroke()
      // Colony towers & domes
      c.fillStyle = '#dbe9f8'
      c.fillRect(-s * 0.65, -s * 0.35, s * 0.36, s * 0.62)
      c.strokeRect(-s * 0.65, -s * 0.35, s * 0.36, s * 0.62)
      c.fillStyle = '#fff9e6'
      c.beginPath(); c.arc(s * 0.08, s * 0.28, s * 0.48, Math.PI, 0); c.closePath(); c.fill(); c.stroke()
      c.fillStyle = '#6fe8ff'
      c.fillRect(-s * 0.25, s * 0.02, s * 0.66, s * 0.14)
      c.strokeRect(-s * 0.25, s * 0.02, s * 0.66, s * 0.14)
      // Spire antenna & red energy orb
      c.beginPath(); c.moveTo(s * 0.08, -s * 0.2); c.lineTo(s * 0.08, -s * 0.72); c.stroke()
      c.fillStyle = '#ff4428'
      c.beginPath(); c.arc(s * 0.08, -s * 0.74, s * 0.12, 0, Math.PI * 2); c.fill(); c.stroke()
      // Side satellite dome
      c.fillStyle = '#b4c9e8'
      c.beginPath(); c.arc(s * 0.68, s * 0.34, s * 0.26, Math.PI, 0); c.closePath(); c.fill(); c.stroke()
    } else if (lm.kind === 'mine') {
      // Spiky Green Cosmic Asteroid/Mine (like bottom-center of reference!)
      const glow = c.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 1.2)
      glow.addColorStop(0, 'rgba(62, 245, 165, 0.55)')
      glow.addColorStop(1, 'rgba(62, 245, 165, 0)')
      c.fillStyle = glow
      c.beginPath(); c.arc(0, 0, s * 1.2, 0, Math.PI * 2); c.fill()
      // Spikes
      c.fillStyle = '#73f0a0'
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10
        c.save(); c.rotate(a)
        c.beginPath(); c.moveTo(-s * 0.11, -s * 0.42); c.lineTo(0, -s * 0.98); c.lineTo(s * 0.11, -s * 0.42); c.closePath()
        c.fill(); c.stroke()
        c.restore()
      }
      c.fillStyle = '#2cb87c'
      c.beginPath(); c.arc(0, 0, s * 0.54, 0, Math.PI * 2); c.fill(); c.stroke()
      c.fillStyle = '#d9ff8c'
      c.beginPath(); c.arc(-s * 0.16, -s * 0.16, s * 0.16, 0, Math.PI * 2); c.fill()
    } else if (lm.kind === 'cones') {
      // Twin Floating Geometric Radar Cones (like top-left of reference!)
      for (const [ox, oy, sc] of [[-s * 0.42, s * 0.18, 0.78], [s * 0.36, -s * 0.22, 0.85]]) {
        c.save(); c.translate(ox, oy); c.scale(sc, sc)
        c.fillStyle = '#d5e4f5'
        c.beginPath()
        c.moveTo(-s * 0.42, -s * 0.32); c.lineTo(s * 0.42, -s * 0.32); c.lineTo(0, s * 0.58); c.closePath()
        c.fill(); c.stroke()
        c.fillStyle = '#ffcb47'
        c.beginPath(); c.ellipse(0, -s * 0.32, s * 0.42, s * 0.15, 0, 0, Math.PI * 2); c.fill(); c.stroke()
        c.fillStyle = '#38c8ff'
        c.beginPath(); c.ellipse(0, -s * 0.32, s * 0.24, s * 0.08, 0, 0, Math.PI * 2); c.fill()
        c.restore()
      }
    } else if (lm.kind === 'saturn') {
      c.rotate(-0.34)
      c.strokeStyle = '#ffda5c'; c.lineWidth = s * 0.22
      c.beginPath(); c.ellipse(0, 0, s * 1.28, s * 0.34, 0, Math.PI, Math.PI * 2); c.stroke()
      c.fillStyle = '#ff8b30'; c.strokeStyle = '#181030'; c.lineWidth = 0.048
      c.beginPath(); c.arc(0, 0, s * 0.62, 0, Math.PI * 2); c.fill(); c.stroke()
      c.fillStyle = '#ffd94d'
      c.fillRect(-s * 0.56, -s * 0.14, s * 1.12, s * 0.16)
      c.strokeStyle = '#ffe26e'; c.lineWidth = s * 0.2
      c.beginPath(); c.ellipse(0, 0, s * 1.28, s * 0.34, 0, 0, Math.PI); c.stroke()
    } else if (lm.kind === 'volcano') {
      // Floating Cosmic Magma Rock
      c.fillStyle = '#6c2234'
      c.beginPath()
      c.moveTo(-s * 0.9, s * 0.45); c.lineTo(-s * 0.26, -s * 0.55); c.lineTo(s * 0.26, -s * 0.55); c.lineTo(s * 0.9, s * 0.45)
      c.quadraticCurveTo(0, s * 0.95, -s * 0.9, s * 0.45); c.closePath(); c.fill(); c.stroke()
      c.fillStyle = '#ffe03b'
      c.beginPath()
      c.moveTo(-s * 0.24, -s * 0.53); c.lineTo(s * 0.24, -s * 0.53); c.lineTo(s * 0.08, s * 0.2); c.lineTo(-s * 0.14, s * 0.34); c.closePath()
      c.fill()
      c.fillStyle = '#fff3d6'
      c.beginPath(); c.arc(0, -s * 0.78, s * 0.2, 0, Math.PI * 2); c.fill(); c.stroke()
    } else if (lm.kind === 'fortress') {
      c.fillStyle = '#6f62c8'
      c.fillRect(-s * 0.7, -s * 0.1, s * 1.4, s * 0.62); c.strokeRect(-s * 0.7, -s * 0.1, s * 1.4, s * 0.62)
      c.fillStyle = '#a494f2'
      c.fillRect(-s * 0.42, -s * 0.55, s * 0.84, s * 0.48); c.strokeRect(-s * 0.42, -s * 0.55, s * 0.84, s * 0.48)
      c.fillStyle = '#ffdf42'
      c.beginPath(); c.arc(0, -s * 0.31, s * 0.19, 0, Math.PI * 2); c.fill(); c.stroke()
      c.fillStyle = '#33ecff'
      c.beginPath(); c.arc(0, -s * 0.82, s * 0.13, 0, Math.PI * 2); c.fill(); c.stroke()
    } else {
      // Crystal cluster
      for (const [x1, tx, x2, ty, col] of [
        [-s * 0.55, -s * 0.7, -s * 0.1, -s * 0.5, '#4ee7ff'],
        [s * 0.55, s * 0.68, s * 0.1, -s * 0.55, '#ff68cc'],
        [-s * 0.28, 0, s * 0.28, -s * 0.85, '#ffe047']
      ]) {
        c.fillStyle = col
        c.beginPath(); c.moveTo(x1, s * 0.55); c.lineTo(tx, ty); c.lineTo(x2, s * 0.55); c.closePath()
        c.fill(); c.stroke()
      }
    }
    c.restore()
  }

  // ---- 3. 3D Floating Curved Sky-Bridge Path Builder ----
  // Build smooth curved stroke geometry for a subset of nodes (by layer).
  function traceBridgeLayer(c, nodeFilter) {
    c.beginPath()
    for (const nd of nodes) {
      if (!nodeFilter(nd)) continue
      const adj = links[nd.id]
      if (!adj || !adj.length) continue
      if (adj.length === 1) {
        const [mx, my] = midPt(nd.id, adj[0])
        c.moveTo(mx, my)
        c.lineTo(nd.x, nd.y)
      } else if (adj.length === 2) {
        const [m1x, m1y] = midPt(nd.id, adj[0])
        const [m2x, m2y] = midPt(nd.id, adj[1])
        c.moveTo(m1x, m1y)
        c.quadraticCurveTo(nd.x, nd.y, m2x, m2y)
      } else {
        // Junction: draw smooth arms from every adjacent midpoint into the node center
        // plus soft curved fillets between neighbors.
        for (let i = 0; i < adj.length; i++) {
          const [mx, my] = midPt(nd.id, adj[i])
          c.moveTo(mx, my)
          c.lineTo(nd.x, nd.y)
        }
      }
    }
  }

  // Draw warm craggy stalactite cliff ridges seamlessly attached beneath horizontal floating bridges.
  function drawCliffTeeth(c, nodeFilter, rng) {
    c.save()
    c.fillStyle = theme.cliffDeep
    c.strokeStyle = theme.bridgeInk
    c.lineWidth = 0.032
    for (const nd of nodes) {
      if (!nodeFilter(nd)) continue
      const adj = links[nd.id]
      if (!adj || !adj.length) continue
      for (const n of adj) {
        if (n < nd.id && nodeFilter(nodes[n])) continue
        const [x1, y1] = [nd.x, nd.y]
        const [x2, y2] = [nodes[n].x, nodes[n].y]
        const horiz = Math.abs(x2 - x1) > Math.abs(y2 - y1) * 0.7
        if (!horiz) continue
        const steps = 4
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps
          const px = x1 + (x2 - x1) * t
          const py = y1 + (y2 - y1) * t + BRIDGE_W * 0.44 + CLIFF_DY * 0.65
          const tw = 0.08 + rng() * 0.055
          const th = 0.10 + rng() * 0.13
          c.beginPath()
          c.moveTo(px - tw, py - 0.04)
          c.lineTo(px + (rng() - 0.5) * 0.035, py + th)
          c.lineTo(px + tw, py - 0.04)
          c.closePath()
          c.fill()
          c.stroke()
        }
      }
    }
    c.restore()
  }

  // Draw subtle hand-inked paving stone joints across golden sky-bridges.
  function drawStoneSeams(c, nodeFilter) {
    c.save()
    c.strokeStyle = theme.bridgeSeam
    c.lineWidth = 0.03
    c.lineCap = 'butt'
    for (const nd of nodes) {
      if (!nodeFilter(nd)) continue
      const adj = links[nd.id]
      if (!adj || !adj.length) continue
      for (const n of adj) {
        if (n < nd.id && nodeFilter(nodes[n])) continue
        const ax = nd.x, ay = nd.y, bx = nodes[n].x, by = nodes[n].y
        const dx = bx - ax, dy = by - ay
        const len = Math.hypot(dx, dy)
        if (len < 0.01) continue
        const nx = -dy / len, ny = dx / len
        const half = BRIDGE_W * 0.42
        for (const t of [0.25, 0.5, 0.75]) {
          const px = ax + dx * t, py = ay + dy * t
          c.beginPath()
          c.moveTo(px - nx * half, py - ny * half)
          c.lineTo(px + nx * half, py + ny * half)
          c.stroke()
        }
      }
    }
    c.restore()
  }

  // Render a complete 3D floating stone bridge layer (shadow -> rock cliff -> dark ink -> golden deck -> sunlit rim -> stone seams).
  function renderBridgeLayer(c, nodeFilter, rng, { castShadow = false, buttCap = false } = {}) {
    c.save()
    c.lineJoin = 'round'
    c.lineCap = buttCap ? 'butt' : 'round'

    if (castShadow) {
      // Cast localized soft shadow directly across the underpass intersection beneath each overpass
      for (const nd of nodes) {
        if (!nodeFilter(nd)) continue
        const adj = links[nd.id]
        if (!adj || adj.length !== 2) continue
        const a = nodes[adj[0]], b = nodes[adj[1]]
        const s1x = nd.x + (a.x - nd.x) * 0.38, s1y = nd.y + (a.y - nd.y) * 0.38
        const s2x = nd.x + (b.x - nd.x) * 0.38, s2y = nd.y + (b.y - nd.y) * 0.38
        c.save()
        c.translate(0, CLIFF_DY * 1.15)
        c.beginPath()
        c.moveTo(s1x, s1y)
        c.quadraticCurveTo(nd.x, nd.y, s2x, s2y)
        c.strokeStyle = 'rgba(6, 5, 24, 0.62)'
        c.lineWidth = BRIDGE_W + 0.24
        c.stroke()
        c.restore()
      }
    } else {
      c.save()
      c.translate(0, CLIFF_DY * 1.45)
      traceBridgeLayer(c, nodeFilter)
      c.strokeStyle = 'rgba(5, 6, 26, 0.42)'
      c.lineWidth = BRIDGE_W + 0.14
      c.stroke()
      c.restore()
    }

    // 2. Jagged rocky stalactite teeth underneath the bridge
    drawCliffTeeth(c, nodeFilter, rng)

    // 3. 3D Extruded rock underside skirt
    c.save()
    c.translate(0, CLIFF_DY)
    traceBridgeLayer(c, nodeFilter)
    c.strokeStyle = theme.bridgeInk
    c.lineWidth = BRIDGE_W + 0.08
    c.stroke()
    c.strokeStyle = theme.cliffDeep
    c.lineWidth = BRIDGE_W
    c.stroke()
    c.restore()

    c.save()
    c.translate(0, CLIFF_DY * 0.55)
    traceBridgeLayer(c, nodeFilter)
    c.strokeStyle = theme.cliffDark
    c.lineWidth = BRIDGE_W - 0.02
    c.stroke()
    c.restore()

    // 4. Bridge deck bold dark comic ink border
    traceBridgeLayer(c, nodeFilter)
    c.strokeStyle = theme.bridgeInk
    c.lineWidth = BRIDGE_W + 0.085
    c.stroke()

    // 5. Golden sandstone deck base + warm sunlit upper face + bright crest highlight
    c.strokeStyle = theme.bridgeMid
    c.lineWidth = BRIDGE_W
    c.stroke()

    c.save()
    c.translate(0, -0.022)
    traceBridgeLayer(c, nodeFilter)
    c.strokeStyle = theme.bridgeTop
    c.lineWidth = BRIDGE_W * 0.82
    c.stroke()
    c.restore()

    c.save()
    c.translate(0, -0.07)
    traceBridgeLayer(c, nodeFilter)
    c.strokeStyle = theme.bridgeHi
    c.lineWidth = BRIDGE_W * 0.22
    c.globalAlpha = 0.72
    c.stroke()
    c.restore()

    // 6. Subtle hand-inked stepping-stone seams
    drawStoneSeams(c, nodeFilter)

    c.restore()
  }

  // Draw the iconic 3D Stepped START Stone Pedestal + docked retro Starfighter!
  function drawStartPedestal(c) {
    const [sx, sy] = point(start)
    c.save()
    c.translate(sx, sy)
    c.strokeStyle = theme.bridgeInk
    c.lineWidth = 0.045
    // Lower step
    c.fillStyle = theme.cliffDark
    c.beginPath(); c.roundRect(-0.46, -0.26, 0.92, 0.68, 0.14); c.fill(); c.stroke()
    c.fillStyle = theme.bridgeMid
    c.beginPath(); c.roundRect(-0.46, -0.36, 0.92, 0.62, 0.14); c.fill(); c.stroke()
    // Upper glowing launch pad
    c.fillStyle = '#38d996'
    c.beginPath(); c.roundRect(-0.33, -0.27, 0.66, 0.44, 0.1); c.fill(); c.stroke()
    c.fillStyle = '#d8ffeb'
    c.beginPath(); c.arc(0, -0.05, 0.12, 0, Math.PI * 2); c.fill()
    c.restore()
  }

  function resize() {
    const arena = box.parentNode
    const cell = Math.max(20, Math.min((arena.clientWidth - 20) / cols, (arena.clientHeight - 54) / rows))
    const dpr = Math.min(devicePixelRatio || 1, 2.5)
    cellPx = Math.ceil(cell * dpr)
    box.style.width = cell * cols + 'px'
    box.style.height = cell * rows + 'px'

    for (const canvas of [base, ink, overpassCanvas, fogCanvas]) {
      canvas.width = cols * cellPx
      canvas.height = rows * cellPx
      const c = canvas.getContext('2d')
      c.setTransform(cellPx, 0, 0, cellPx, 0, 0)
      c.lineJoin = c.lineCap = 'round'
    }

    const c = base.getContext('2d')
    const rng = mulberry32(boardSeed)

    // 1. Vibrant cosmic nebula starry sky
    drawCosmicSky(c, rng)

    // 2. Floating sci-fi bases, space mines, ringed planets & cones in open voids
    for (const lm of landmarks) drawLandmark(c, lm)

    // 3. Underpass bridges (lowest 3D elevation — slightly shaded!)
    renderBridgeLayer(c, nd => nd.layer === -1, rng, { buttCap: false })
    // Soft ambient shadow across underpass centers to emphasize depth
    c.save()
    for (const nd of nodes) {
      if (nd.layer !== -1) continue
      const g = c.createRadialGradient(nd.x, nd.y, 0.05, nd.x, nd.y, 0.46)
      g.addColorStop(0, 'rgba(8, 6, 28, 0.62)')
      g.addColorStop(1, 'rgba(8, 6, 28, 0)')
      c.fillStyle = g
      c.beginPath(); c.arc(nd.x, nd.y, 0.46, 0, Math.PI * 2); c.fill()
    }
    c.restore()

    // 4. Normal ground-level floating bridges
    renderBridgeLayer(c, nd => nd.layer === 0, rng, { buttCap: false })

    // 5. 3D Stepped START launch pedestal
    drawStartPedestal(c)

    // 6. Pre-render Overpass bridges onto dedicated `overpassCanvas` for true 3D over-under occlusion!
    overpassCtx.clearRect(0, 0, cols, rows)
    renderBridgeLayer(overpassCtx, nd => nd.layer === 1, rng, { castShadow: true, buttCap: true })
  }

  // ---- Dynamic Layer Helpers ----
  function fillStroke(color, outline = '#181030', width = 0.045) {
    ctx.fillStyle = color
    ctx.fill()
    if (outline) {
      ctx.lineWidth = width
      ctx.strokeStyle = outline
      ctx.stroke()
    }
  }

  function disk(x, y, r, color, outline = '#181030', width = 0.045) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    fillStroke(color, outline, width)
  }

  // Draw a subset of path segments (either ONLY underpass segments, OR non-underpass segments)
  // so the glowing light trail visibly ducks UNDER overpass bridges!
  function strokePathLayer(ids, color, width, underpassOnly, dash = [], dashOffset = 0) {
    if (ids.length < 2) return
    ctx.beginPath()
    ctx.setLineDash(dash)
    ctx.lineDashOffset = dashOffset
    ctx.strokeStyle = color
    ctx.lineWidth = width
    for (let i = 0; i < ids.length - 1; i++) {
      const a = nodes[ids[i]], b = nodes[ids[i + 1]]
      const isUnder = a.layer === -1 || b.layer === -1
      if (isUnder !== underpassOnly) continue
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
    }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.lineDashOffset = 0
  }

  function drawTrailLayer(underpassOnly, t) {
    strokePathLayer(player.history, theme.history, 0.10, underpassOnly)
    ctx.save()
    ctx.shadowColor = theme.trailGlow
    ctx.shadowBlur = underpassOnly ? 4 : 11
    strokePathLayer(player.trail, theme.trailOuter, 0.19, underpassOnly)
    ctx.restore()
    strokePathLayer(player.trail, theme.trailInner, 0.085, underpassOnly)

    // Traveling luminous starlight pulse beads along the trail
    if (player.trail.length > 2) {
      const segs = player.trail.length - 1
      const pulseCount = Math.min(4, Math.max(1, Math.floor(segs / 6)))
      for (let p = 0; p < pulseCount; p++) {
        const pos = ((t * 3.8 + (p * segs) / pulseCount) % segs)
        const idx = Math.floor(pos)
        const frac = pos - idx
        const a = nodes[player.trail[idx]], b = nodes[player.trail[idx + 1]]
        const isUnder = a.layer === -1 || b.layer === -1
        if (isUnder !== underpassOnly) continue
        const px = a.x + (b.x - a.x) * frac
        const py = a.y + (b.y - a.y) * frac
        ctx.save()
        ctx.fillStyle = '#ffffff'
        ctx.shadowColor = theme.trailGlow
        ctx.shadowBlur = 10
        ctx.beginPath(); ctx.arc(px, py, 0.085, 0, Math.PI * 2); ctx.fill()
        ctx.restore()
      }
    }
  }

  // Original cute-fierce retro Kaiju monsters standing on dead-end floating bridges!
  function drawMonster(m, t) {
    const [x, y] = point(m.cell)
    const roarLeft = monsterRoar.get(m.cell) || 0
    const shake = roarLeft > 0 ? Math.sin(t * 48) * 0.07 : 0
    const bob = Math.sin(t * 3.4 + m.cell) * 0.03
    ctx.save()
    ctx.translate(x + shake, y - 0.12 + bob)
    const sc = roarLeft > 0 ? 1.15 : 1
    ctx.scale(sc, sc)
    ctx.strokeStyle = '#150d29'
    ctx.lineWidth = 0.045

    // Ground shadow on bridge
    ctx.fillStyle = 'rgba(18, 8, 30, 0.35)'
    ctx.beginPath(); ctx.ellipse(0, 0.24, 0.24, 0.09, 0, 0, Math.PI * 2); ctx.fill()

    if (m.kind === 'dino') {
      // Horned Space Dino (teal with orange spikes & yellow belly)
      ctx.fillStyle = '#ff6b26'
      for (const [sx, sy] of [[0.18, -0.18], [0.24, -0.02], [0.22, 0.12]]) {
        ctx.beginPath(); ctx.moveTo(sx - 0.08, sy - 0.06); ctx.lineTo(sx + 0.09, sy); ctx.lineTo(sx - 0.06, sy + 0.07); ctx.closePath(); ctx.fill(); ctx.stroke()
      }
      ctx.fillStyle = '#19b89c'
      ctx.beginPath(); ctx.ellipse(0, 0.05, 0.22, 0.24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.beginPath(); ctx.ellipse(-0.05, -0.17, 0.20, 0.15, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ffda48'
      ctx.beginPath(); ctx.ellipse(-0.06, 0.08, 0.11, 0.15, 0.1, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-0.09, -0.20, 0.055, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#12122a'; ctx.beginPath(); ctx.arc(-0.11, -0.20, 0.028, 0, Math.PI * 2); ctx.fill()
    } else if (m.kind === 'beetle') {
      // Armored Cyber-Beetle Kaiju (purple-indigo with golden horn)
      ctx.fillStyle = '#ffce36'
      ctx.beginPath(); ctx.moveTo(-0.06, -0.2); ctx.lineTo(0, -0.42); ctx.lineTo(0.06, -0.2); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#6838b8'
      ctx.beginPath(); ctx.ellipse(0, 0.02, 0.24, 0.24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ff4f8b'
      for (const ex of [-0.09, 0.09]) {
        ctx.beginPath(); ctx.arc(ex, -0.06, 0.055, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      }
      ctx.fillStyle = '#ffdd59'
      ctx.fillRect(-0.14, 0.07, 0.28, 0.07)
    } else if (m.kind === 'cyclops') {
      // Red Horned Star-Cyclops
      ctx.fillStyle = '#ffe052'
      for (const sx of [-0.15, 0.15]) {
        ctx.beginPath(); ctx.moveTo(sx, -0.18); ctx.lineTo(sx * 1.45, -0.38); ctx.lineTo(sx * 0.4, -0.24); ctx.closePath(); ctx.fill(); ctx.stroke()
      }
      ctx.fillStyle = '#e63c48'
      ctx.beginPath(); ctx.ellipse(0, 0.02, 0.23, 0.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#fff9d6'
      ctx.beginPath(); ctx.arc(0, -0.05, 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#181430'
      ctx.beginPath(); ctx.arc(0, -0.05, 0.055, 0, Math.PI * 2); ctx.fill()
    } else if (m.kind === 'golem') {
      // Rock-Crystal Space Golem
      ctx.fillStyle = '#7c5642'
      ctx.beginPath(); ctx.roundRect(-0.24, -0.22, 0.48, 0.44, 0.09); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#42f2ff'
      ctx.fillRect(-0.15, -0.10, 0.30, 0.09)
      ctx.strokeRect(-0.15, -0.10, 0.30, 0.09)
      ctx.fillStyle = '#ff9d28'
      ctx.beginPath(); ctx.moveTo(-0.12, -0.22); ctx.lineTo(0, -0.38); ctx.lineTo(0.12, -0.22); ctx.closePath(); ctx.fill(); ctx.stroke()
    } else if (m.kind === 'moth') {
      // Winged Void-Moth
      const flap = Math.sin(t * 9 + m.cell) * 0.18
      ctx.fillStyle = '#ff72b6'
      ctx.beginPath(); ctx.ellipse(-0.22, -0.04, 0.19, 0.13, -0.4 + flap, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.beginPath(); ctx.ellipse(0.22, -0.04, 0.19, 0.13, 0.4 - flap, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#382a6b'
      ctx.beginPath(); ctx.ellipse(0, 0.02, 0.14, 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ffeb4d'
      for (const ex of [-0.055, 0.055]) { ctx.beginPath(); ctx.arc(ex, -0.07, 0.04, 0, Math.PI * 2); ctx.fill() }
    } else {
      // Star-Squid Alien
      ctx.fillStyle = '#3498e8'
      ctx.beginPath(); ctx.arc(0, -0.06, 0.22, Math.PI, 0); ctx.lineTo(0.22, 0.18); ctx.lineTo(0.10, 0.08); ctx.lineTo(0, 0.20); ctx.lineTo(-0.10, 0.08); ctx.lineTo(-0.22, 0.18); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ffdf38'
      for (const ex of [-0.08, 0.08]) { ctx.beginPath(); ctx.arc(ex, -0.06, 0.055, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
    }
    ctx.restore()
  }

  function drawCrystal(x, y, t, idx) {
    const bob = Math.sin(t * 3.8 + idx * 1.4) * 0.05
    const pulse = 0.85 + Math.sin(t * 4.5 + idx) * 0.15
    ctx.save()
    ctx.translate(x, y + bob)
    ctx.fillStyle = 'rgba(94, 244, 255, 0.34)'
    ctx.beginPath(); ctx.arc(0, 0, 0.28 * pulse, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath()
    ctx.moveTo(0, -0.25); ctx.lineTo(0.18, -0.02); ctx.lineTo(0, 0.24); ctx.lineTo(-0.18, -0.02); ctx.closePath()
    fillStroke('#49ecff', '#161136', 0.045)
    ctx.beginPath()
    ctx.moveTo(0, -0.17); ctx.lineTo(0.09, -0.01); ctx.lineTo(0, 0.15); ctx.lineTo(-0.09, -0.01); ctx.closePath()
    ctx.fillStyle = '#fff06a'; ctx.fill()
    ctx.restore()
  }

  function drawSwitch(gate, unlocked, t) {
    const [x, y] = point(gate.switchCell)
    const pal = gateColors[gate.color] || gateColors.cyan
    ctx.save()
    ctx.translate(x, y)
    if (!unlocked) {
      const ring = (t * 0.85) % 1
      ctx.strokeStyle = pal.main
      ctx.globalAlpha = (1 - ring) * 0.78
      ctx.lineWidth = 0.045
      ctx.beginPath(); ctx.arc(0, 0, 0.18 + ring * 0.26, 0, Math.PI * 2); ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 6
      const r = 0.26
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.closePath()
    fillStroke(unlocked ? '#5ae09a' : pal.main, '#161036', 0.048)
    if (unlocked) {
      ctx.beginPath(); ctx.moveTo(-0.10, 0.01); ctx.lineTo(-0.01, 0.10); ctx.lineTo(0.12, -0.09)
      ctx.strokeStyle = '#123a2c'; ctx.lineWidth = 0.065; ctx.stroke()
    } else {
      ctx.fillStyle = pal.light
      ctx.beginPath()
      ctx.moveTo(0.02, -0.15); ctx.lineTo(-0.09, 0.02); ctx.lineTo(0.01, 0.02)
      ctx.lineTo(-0.03, 0.15); ctx.lineTo(0.10, -0.02); ctx.lineTo(0.0, -0.02); ctx.closePath(); ctx.fill()
    }
    ctx.restore()
  }

  function drawGate(gate, unlocked, t) {
    const [ax, ay] = point(gate.a)
    const [bx, by] = point(gate.b)
    const mx = (ax + bx) / 2, my = (ay + by) / 2
    const angle = Math.atan2(by - ay, bx - ax) + Math.PI / 2
    const pal = gateColors[gate.color] || gateColors.cyan

    ctx.save()
    ctx.translate(mx, my)
    ctx.rotate(angle)
    for (const ex of [-0.28, 0.28]) {
      ctx.fillStyle = unlocked ? '#7084a0' : pal.dark
      ctx.strokeStyle = '#161032'; ctx.lineWidth = 0.042
      ctx.beginPath(); ctx.arc(ex, 0, 0.09, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    }
    if (!unlocked) {
      const pulse = 0.8 + Math.sin(t * 10 + gate.id) * 0.2
      ctx.save()
      ctx.shadowColor = pal.glow; ctx.shadowBlur = 12
      ctx.strokeStyle = pal.main; ctx.lineWidth = 0.13 * pulse
      ctx.beginPath(); ctx.moveTo(-0.24, 0); ctx.lineTo(0.24, 0); ctx.stroke()
      ctx.strokeStyle = pal.light; ctx.lineWidth = 0.05
      ctx.beginPath(); ctx.moveTo(-0.24, 0); ctx.lineTo(0.24, 0); ctx.stroke()
      ctx.restore()
      ctx.beginPath()
      ctx.moveTo(0, -0.13); ctx.lineTo(0.13, 0); ctx.lineTo(0, 0.13); ctx.lineTo(-0.13, 0); ctx.closePath()
      fillStroke(pal.main, '#161032', 0.042)
    }
    ctx.restore()
  }

  // Radiant Golden Goal Energy Core / Star Relic (inspired by reference image's glowing golden relic!)
  function drawGoal(t) {
    const [gx, gy] = point(goal)
    ctx.save()
    ctx.translate(gx, gy)

    // Radiant rotating comic sunburst behind goal
    ctx.save()
    ctx.rotate(t * 0.85)
    const aura = 0.92 + Math.sin(t * 4) * 0.09
    ctx.scale(aura, aura)
    drawStarShape(ctx, 0, 0, 0.48, 0.27, 8)
    ctx.fillStyle = 'rgba(255, 220, 62, 0.45)'
    ctx.fill()
    ctx.restore()

    // Glowing platform pedestal ring
    disk(0, 0.04, 0.34, '#ff9824', '#181032', 0.048)

    // Gleaming 5-point Starlight Core
    const bob = 0.96 + Math.sin(t * 4.6) * 0.05
    ctx.scale(bob, bob)
    drawStarShape(ctx, 0, -0.02, 0.36, 0.17, 5)
    fillStroke('#ffe426', '#a8340c', 0.052)
    ctx.fillStyle = '#fffcd6'
    ctx.beginPath(); ctx.arc(-0.06, -0.08, 0.06, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  }

  function drawHero(t, dimUnder = false) {
    const bob = Math.sin(t * 5.2) * 0.022
    ctx.save()
    ctx.translate(heroVis.x, heroVis.y - 0.04 + bob)
    if (dimUnder) ctx.globalAlpha = 0.72

    // Fluttering red retro scarf trailing opposite travel direction
    const angle = Math.atan2(-heroVis.dy, -heroVis.dx)
    ctx.save()
    ctx.rotate(angle)
    const wave = Math.sin(t * 10) * 0.055
    ctx.beginPath()
    ctx.moveTo(0.14, -0.06)
    ctx.quadraticCurveTo(0.36, -0.12 + wave, 0.48, -0.03 + wave)
    ctx.lineTo(0.42, 0.10 + wave)
    ctx.quadraticCurveTo(0.28, 0.05, 0.13, 0.07)
    ctx.closePath()
    fillStroke('#eb351d', '#161036', 0.04)
    ctx.restore()

    // Vintage round white space helmet with golden star crest
    disk(0, 0, 0.33, '#fffaf0', '#161238', 0.05)
    ctx.fillStyle = '#e8351c'
    ctx.fillRect(-0.08, -0.31, 0.16, 0.20)
    ctx.fillStyle = '#ffdf38'
    drawStarShape(ctx, 0, -0.22, 0.072, 0.032, 5); ctx.fill()

    // Bubble glass visor face
    ctx.beginPath()
    ctx.ellipse(0, 0.06, 0.255, 0.205, 0, 0, Math.PI * 2)
    fillStroke('#ffcf8f', '#192446', 0.05)

    // Expressive eyes looking in travel direction
    const lookX = Math.max(-0.038, Math.min(0.038, heroVis.dx * 0.035))
    const lookY = Math.max(-0.028, Math.min(0.028, heroVis.dy * 0.025))
    for (const ex of [-0.095, 0.095]) {
      disk(ex + lookX, 0.035 + lookY, 0.04, '#171934', null)
      disk(ex + lookX - 0.012, 0.022 + lookY, 0.014, '#ffffff', null)
    }
    ctx.fillStyle = 'rgba(245, 98, 72, 0.44)'
    ctx.beginPath(); ctx.arc(-0.145, 0.09, 0.036, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.arc(0.145, 0.09, 0.036, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath()
    ctx.arc(lookX * 0.5, 0.085, 0.062, 0.15, Math.PI - 0.15)
    ctx.lineWidth = 0.03; ctx.strokeStyle = '#221328'; ctx.stroke()
    ctx.restore()
  }

  function updateFx(dt) {
    const [tx, ty] = point(player.position)
    if (player.position !== heroVis.lastPos) {
      const [ox, oy] = point(heroVis.lastPos)
      const ddx = tx - ox, ddy = ty - oy
      if (Math.hypot(ddx, ddy) > 0.01) {
        const len = Math.hypot(ddx, ddy)
        heroVis.dx = ddx / len
        heroVis.dy = ddy / len
      }
      if (particles.length < 90) {
        particles.push({
          x: ox + (Math.random() - 0.5) * 0.2,
          y: oy + (Math.random() - 0.5) * 0.2,
          vx: (Math.random() - 0.5) * 0.4,
          vy: (Math.random() - 0.5) * 0.4,
          r: 0.055,
          color: '#ffea54',
          life: 0.36,
          maxLife: 0.36,
          star: true
        })
      }
      heroVis.lastPos = player.position
    }
    const lerp = 1 - Math.exp(-dt * 24)
    heroVis.x += (tx - heroVis.x) * lerp
    heroVis.y += (ty - heroVis.y) * lerp
    if (Math.hypot(tx - heroVis.x, ty - heroVis.y) < 0.005) {
      heroVis.x = tx; heroVis.y = ty
    }

    for (const [cell, rem] of monsterRoar.entries()) {
      if (rem - dt <= 0) monsterRoar.delete(cell)
      else monsterRoar.set(cell, rem - dt)
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.life -= dt
      if (p.life <= 0) { particles.splice(i, 1); continue }
      p.x += p.vx * dt; p.y += p.vy * dt
      p.vx *= 0.94; p.vy *= 0.94
    }

    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i]
      b.t += dt
      if (b.t >= b.dur) {
        if (!b.burstDone) {
          b.burstDone = true
          spawnBurst(b.gx, b.gy, [b.color, b.light, '#ffe44c'], 18, 2.6, 0.55)
        }
        beams.splice(i, 1)
      }
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i]
      pop.life -= dt
      pop.y -= dt * 0.65
      if (pop.life <= 0) popups.splice(i, 1)
    }
  }

  function drawFx() {
    for (const b of beams) {
      const u = Math.min(1, b.t / b.dur)
      const cx = b.sx + (b.gx - b.sx) * u
      const cy = b.sy + (b.gy - b.sy) * u
      ctx.save()
      ctx.strokeStyle = b.color
      ctx.lineWidth = 0.13
      ctx.globalAlpha = 0.8 * (1 - u * 0.4)
      ctx.beginPath(); ctx.moveTo(b.sx, b.sy); ctx.lineTo(cx, cy); ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = b.color; ctx.shadowBlur = 12
      ctx.beginPath(); ctx.arc(cx, cy, 0.15, 0, Math.PI * 2); ctx.fill()
      ctx.restore()
    }

    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife)
      ctx.save()
      ctx.globalAlpha = a
      ctx.fillStyle = p.color
      if (p.star) {
        drawStarShape(ctx, p.x, p.y, p.r * 1.45, p.r * 0.55, 4); ctx.fill()
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * a, 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
    }

    for (const pop of popups) {
      const a = Math.min(1, (pop.life / pop.maxLife) * 1.5)
      ctx.save()
      ctx.globalAlpha = a
      ctx.font = '900 0.36px "Microsoft YaHei", Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 0.08
      ctx.strokeStyle = '#140c2b'
      ctx.strokeText(pop.text, pop.x, pop.y)
      ctx.fillStyle = pop.color
      ctx.fillText(pop.text, pop.x, pop.y)
      ctx.restore()
    }
  }

  function drawFog(t, answerPath) {
    fogCtx.save()
    fogCtx.globalCompositeOperation = 'source-over'
    fogCtx.clearRect(0, 0, cols, rows)
    fogCtx.fillStyle = theme.fogColor
    fogCtx.fillRect(0, 0, cols, rows)
    fogCtx.globalCompositeOperation = 'destination-out'

    const seen = new Set(player.history)
    for (const id of seen) {
      const [vx, vy] = point(id)
      const g = fogCtx.createRadialGradient(vx, vy, 0.08, vx, vy, 0.95)
      g.addColorStop(0, 'rgba(0,0,0,0.52)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      fogCtx.fillStyle = g
      fogCtx.beginPath(); fogCtx.arc(vx, vy, 0.95, 0, Math.PI * 2); fogCtx.fill()
    }

    const beacons = [goal, ...board.gates.filter(g => !(player.unlockedMask & g.bit)).map(g => g.switchCell)]
    for (const bid of beacons) {
      const [bx, by] = point(bid)
      const g = fogCtx.createRadialGradient(bx, by, 0.12, bx, by, 1.25)
      g.addColorStop(0, 'rgba(0,0,0,0.72)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      fogCtx.fillStyle = g
      fogCtx.beginPath(); fogCtx.arc(bx, by, 1.25, 0, Math.PI * 2); fogCtx.fill()
    }

    const radius = (board.level <= 1 ? 2.6 : 2.35) + Math.sin(t * 3.1) * 0.08
    const heroGrad = fogCtx.createRadialGradient(heroVis.x, heroVis.y, 0.45, heroVis.x, heroVis.y, radius)
    heroGrad.addColorStop(0, 'rgba(0,0,0,1)')
    heroGrad.addColorStop(0.58, 'rgba(0,0,0,0.92)')
    heroGrad.addColorStop(1, 'rgba(0,0,0,0)')
    fogCtx.fillStyle = heroGrad
    fogCtx.beginPath(); fogCtx.arc(heroVis.x, heroVis.y, radius, 0, Math.PI * 2); fogCtx.fill()
    fogCtx.restore()

    ctx.save()
    ctx.drawImage(fogCanvas, 0, 0, cols, rows)
    const warm = ctx.createRadialGradient(heroVis.x, heroVis.y, 0.3, heroVis.x, heroVis.y, radius * 0.9)
    warm.addColorStop(0, 'rgba(255, 232, 120, 0.14)')
    warm.addColorStop(1, 'rgba(255, 210, 90, 0)')
    ctx.fillStyle = warm
    ctx.beginPath(); ctx.arc(heroVis.x, heroVis.y, radius, 0, Math.PI * 2); ctx.fill()
    ctx.restore()

    if (answerPath) {
      strokePathLayer(answerPath, 'rgba(72, 235, 255, 0.88)', 0.10, false, [0.15, 0.16], -t * 1.6)
    }
  }

  function draw(answer = false, hint = false, fog = false, now = performance.now()) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
    lastTime = now
    const t = now / 1000
    updateFx(dt)

    ctx.clearRect(0, 0, cols, rows)

    // --- PASS 1: Underpass layer (BELOW overpass bridges!) ---
    drawTrailLayer(true, t)
    let answerPath = null
    if (answer) {
      answerPath = Maze.solution(board, player.position, player.unlockedMask)
      strokePathLayer(answerPath, 'rgba(54, 232, 255, 0.72)', 0.10, true, [0.14, 0.16], -t * 1.5)
    }
    const heroIsUnder = nodes[player.position].layer === -1
    if (heroIsUnder) drawHero(t, true)

    // --- PASS 2: Overpass Bridges (TRUE 3D OVER-UNDER OCCLUSION!) ---
    ctx.drawImage(overpassCanvas, 0, 0, cols, rows)

    // --- PASS 3: Ground & Overpass layer (ON TOP of overpass bridges!) ---
    drawTrailLayer(false, t)
    if (answerPath) {
      ctx.save()
      ctx.shadowColor = '#1ce8ff'
      ctx.shadowBlur = 7
      strokePathLayer(answerPath, '#3ef2ff', 0.105, false, [0.15, 0.16], -t * 1.5)
      ctx.restore()
    }

    // Collectible Light Crystals
    for (let i = 0; i < board.crystals.length; i++) {
      const cid = board.crystals[i]
      if (player.collected.has(cid)) continue
      const [cx, cy] = point(cid)
      drawCrystal(cx, cy, t, i)
    }

    // Energy Switches & Laser Gates
    for (const gate of board.gates) {
      const unlocked = !!(player.unlockedMask & gate.bit)
      drawSwitch(gate, unlocked, t)
      drawGate(gate, unlocked, t)
    }

    // Dead-End Kaiju Guardians
    for (const m of monsters) drawMonster(m, t)

    // Hint Chevron
    if (hint) {
      const route = answerPath || Maze.solution(board, player.position, player.unlockedMask)
      if (route.length > 1) {
        const [x, y] = point(route[1])
        const [a, b] = point(player.position)
        const ang = Math.atan2(y - b, x - a)
        const pulse = Math.sin(t * 7) * 0.055
        ctx.save()
        ctx.translate(x + Math.cos(ang) * pulse, y + Math.sin(ang) * pulse)
        ctx.rotate(ang)
        ctx.beginPath()
        ctx.moveTo(-0.28, -0.09); ctx.lineTo(-0.02, -0.09); ctx.lineTo(-0.02, -0.24)
        ctx.lineTo(0.27, 0); ctx.lineTo(-0.02, 0.24); ctx.lineTo(-0.02, 0.09); ctx.lineTo(-0.28, 0.09)
        ctx.closePath()
        fillStroke('#40f09e', '#131838', 0.045)
        ctx.restore()
      }
    }

    // Radiant Goal Energy Core
    drawGoal(t)

    // Hero on normal / overpass bridges
    if (!heroIsUnder) drawHero(t, false)

    // Optional Starlight Fog
    if (fog) drawFog(t, answerPath)

    // Foreground Particles, Energy Beams & Comic Popups
    drawFx()
  }

  return { resize, draw, fxCrystal, fxUnlock, fxMonster, fxBump, fxWin, snapHero }
}
