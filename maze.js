'use strict'
const Maze = (() => {
  const configs = [
    {
      name: '简单',
      world: '月球能源基地',
      mission: '月面基地的光能核心被太空怪兽藏在了浮桥尽头，穿越星空立交桥夺回光明吧！',
      cols: 9, rows: 6,
      branchBias: 0.20, weaveBias: 0.65,
      landmarks: 2, gates: 0, crystals: 3, monsters: 3,
      kinds: ['base', 'mine', 'saturn', 'cones']
    },
    {
      name: '中等',
      world: '熔岩星环桥',
      mission: '熔岩星的悬空石桥纵横交错，先点亮能量开关解除护盾，避开怪兽伏击！',
      cols: 12, rows: 8,
      branchBias: 0.30, weaveBias: 0.78,
      landmarks: 3, gates: 1, crystals: 4, monsters: 4,
      kinds: ['volcano', 'base', 'mine', 'saturn', 'cones']
    },
    {
      name: '困难',
      world: '怪兽星域迷宫',
      mission: '多层立体宇宙浮桥与双色激光门封锁了星域，巧用立交穿插突破重围！',
      cols: 15, rows: 10,
      branchBias: 0.40, weaveBias: 0.86,
      landmarks: 4, gates: 2, crystals: 5, monsters: 5,
      kinds: ['base', 'mine', 'saturn', 'volcano', 'cones', 'crystal']
    },
    {
      name: '极限',
      world: '暗星云终极要塞',
      mission: '超巨型多层星云立交大迷宫！收集光能星晶，挑战一笔直抵光之核心！',
      cols: 19, rows: 12,
      branchBias: 0.48, weaveBias: 0.92,
      landmarks: 5, gates: 2, crystals: 6, monsters: 6,
      kinds: ['fortress', 'base', 'mine', 'saturn', 'volcano', 'cones', 'crystal']
    }
  ]
  const levels = configs.map(c => c.name)
  const monsterKinds = ['dino', 'beetle', 'cyclops', 'golem', 'moth', 'squid']
  const monsterTaunts = [
    '吼！此路不通！',
    '哈哈，走错桥啦！',
    '怪兽埋伏！快掉头！',
    '光能核心不在这边！',
    '此桥已断，快撤退！'
  ]

  function neighbors(id, cols, rows) {
    const cells = []
    const x = id % cols, y = Math.floor(id / cols)
    if (x > 0) cells.push(id - 1)
    if (x < cols - 1) cells.push(id + 1)
    if (y > 0) cells.push(id - cols)
    if (y < rows - 1) cells.push(id + cols)
    return cells
  }

  function edgeKey(a, b) {
    return a < b ? a + ':' + b : b + ':' + a
  }

  function randInt(n) {
    return Math.floor(Math.random() * n)
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randInt(i + 1)
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }

  function isWalkableConnected(cols, rows, blocked) {
    const total = cols * rows
    let start = -1, walkableCount = 0
    for (let i = 0; i < total; i++) {
      if (!blocked[i]) {
        if (start === -1) start = i
        walkableCount++
      }
    }
    if (start === -1) return false
    const seen = new Uint8Array(total)
    const queue = [start]
    seen[start] = 1
    for (let head = 0; head < queue.length; head++) {
      const id = queue[head]
      for (const n of neighbors(id, cols, rows)) {
        if (!blocked[n] && !seen[n]) {
          seen[n] = 1
          queue.push(n)
        }
      }
    }
    return queue.length === walkableCount
  }

  // Carve open cosmic landmark pockets (floating space bases, planets, space mines)
  // while keeping remaining walkable grid 100% connected.
  function placeLandmarks(cols, rows, count, kinds, portrait) {
    const blocked = new Uint8Array(cols * rows)
    const landmarks = []
    const palette = shuffle(kinds.slice())

    // In landscape, reserve top-left (0,0)-(1,0) as open starry sky for the retro slanted mission card!
    if (!portrait && cols >= 9 && rows >= 6) {
      blocked[0] = 1
      blocked[1] = 1
    }

    let tries = 0
    while (landmarks.length < count && tries < 160) {
      tries++
      const w = cols >= 12 && Math.random() < 0.4 ? 2 : 1
      const h = rows >= 8 && Math.random() < 0.35 ? 2 : 1
      const cornerSpot = landmarks.length === 0 && Math.random() < 0.7
      let x, y
      if (cornerSpot) {
        x = Math.random() < 0.5 ? 0 : cols - w
        y = rows - h // prefer bottom corners so top-left mission pocket stays clean
      } else {
        const minX = w > 1 ? 1 : 0
        const minY = h > 1 ? 1 : 0
        const maxX = cols - w - (w > 1 ? 1 : 0)
        const maxY = rows - h - (h > 1 ? 1 : 0)
        if (maxX < minX || maxY < minY) continue
        x = minX + randInt(maxX - minX + 1)
        y = minY + randInt(maxY - minY + 1)
      }
      // Never collide with reserved top-left mission pocket or existing landmarks.
      if (!portrait && y === 0 && x <= 2) continue
      const overlaps = landmarks.some(o =>
        x <= o.x + o.w + 1 && x + w + 1 >= o.x && y <= o.y + o.h + 1 && y + h + 1 >= o.y
      )
      if (overlaps) continue

      const cells = []
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const id = (y + dy) * cols + (x + dx)
          blocked[id] = 1
          cells.push(id)
        }
      }
      if (!isWalkableConnected(cols, rows, blocked)) {
        for (const id of cells) blocked[id] = 0
        continue
      }
      landmarks.push({
        x, y, w, h,
        kind: palette[landmarks.length % palette.length]
      })
    }
    return { blocked, landmarks }
  }

  function bfsDistances(links, root, blockedEdges = null) {
    const dist = new Map([[root, 0]])
    const parent = new Map([[root, -1]])
    const queue = [root]
    for (let head = 0; head < queue.length; head++) {
      const id = queue[head]
      const d = dist.get(id)
      for (const n of links[id]) {
        if (dist.has(n)) continue
        if (blockedEdges && blockedEdges.has(edgeKey(id, n))) continue
        dist.set(n, d + 1)
        parent.set(n, id)
        queue.push(n)
      }
    }
    return { dist, parent, order: queue }
  }

  function multiSourceDist(links, sources, allowedSet, blockedEdges) {
    const dist = new Map()
    const queue = []
    for (const s of sources) {
      if (allowedSet.has(s) && !dist.has(s)) {
        dist.set(s, 0)
        queue.push(s)
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const id = queue[head]
      const d = dist.get(id)
      for (const n of links[id]) {
        if (!allowedSet.has(n) || dist.has(n)) continue
        if (blockedEdges && blockedEdges.has(edgeKey(id, n))) continue
        dist.set(n, d + 1)
        queue.push(n)
      }
    }
    return dist
  }

  function pickBranchSwitch(nodes, links, component, mainPathSet, forbidden, blockedEdges, existingSwitches = []) {
    const allowed = new Set(component.keys())
    const offPathDist = multiSourceDist(links, mainPathSet, allowed, blockedEdges)
    let best = -1, bestScore = -1
    for (const [id, dFromMain] of offPathDist.entries()) {
      if (dFromMain <= 0 || forbidden.has(id)) continue
      if (nodes[id].twin !== -1) continue // Never hide a switch inside an overpass/underpass
      const isDeadEnd = links[id].length === 1 ? 2 : 0
      let spacingBonus = 0
      if (existingSwitches.length) {
        const nx = nodes[id].gx, ny = nodes[id].gy
        const minD = Math.min(...existingSwitches.map(s => Math.abs(nodes[s].gx - nx) + Math.abs(nodes[s].gy - ny)))
        spacingBonus = Math.min(minD, 10) * 1.6
      }
      const score = dFromMain * 3 + isDeadEnd + spacingBonus + Math.random() * 0.5
      if (score > bestScore) {
        bestScore = score
        best = id
      }
    }
    return { cell: best, depth: best === -1 ? 0 : offPathDist.get(best) }
  }

  function placeGates(nodes, links, start, goal, mainPath, gateCount) {
    if (!gateCount || mainPath.length < 10) return []
    const mainSet = new Set(mainPath)
    const L = mainPath.length
    const gates = []
    const forbidden = new Set([start, goal])
    const ranges = gateCount === 1
      ? [[Math.floor(L * 0.48), Math.floor(L * 0.85)]]
      : [
          [Math.floor(L * 0.28), Math.floor(L * 0.54)],
          [Math.floor(L * 0.64), Math.floor(L * 0.90)]
        ]
    const colors = ['cyan', 'magenta']

    for (let g = 0; g < ranges.length; g++) {
      const [lo, hi] = ranges[g]
      const existingSwitches = gates.map(gt => gt.switchCell)
      let chosen = null
      for (let idx = lo; idx <= hi; idx++) {
        if (idx <= 1 || idx >= L - 1) continue
        const a = mainPath[idx - 1], b = mainPath[idx]
        // Keep laser gates on clear open bridge spans, never inside crossings.
        if (nodes[a].twin !== -1 || nodes[b].twin !== -1) continue
        const blocked = new Set([edgeKey(a, b)])
        const comp = bfsDistances(links, start, blocked).dist
        if (g > 0) {
          const prevEdge = new Set([edgeKey(gates[g - 1].a, gates[g - 1].b)])
          const beforePrev = bfsDistances(links, start, prevEdge).dist
          const between = new Map()
          for (const [id, d] of comp.entries()) {
            if (!beforePrev.has(id)) between.set(id, d)
          }
          const candBetween = pickBranchSwitch(nodes, links, between, mainSet, forbidden, blocked, existingSwitches)
          if (candBetween.cell !== -1 && (!chosen || candBetween.depth + 8 > chosen.score)) {
            chosen = { a, b, switchCell: candBetween.cell, score: candBetween.depth + 8 }
            continue
          }
        }
        const cand = pickBranchSwitch(nodes, links, comp, mainSet, forbidden, blocked, existingSwitches)
        if (cand.cell !== -1 && (!chosen || cand.depth > chosen.score)) {
          chosen = { a, b, switchCell: cand.cell, score: cand.depth }
        }
      }
      if (chosen) {
        forbidden.add(chosen.switchCell)
        gates.push({
          id: g,
          bit: 1 << g,
          a: chosen.a,
          b: chosen.b,
          edge: edgeKey(chosen.a, chosen.b),
          switchCell: chosen.switchCell,
          color: colors[g]
        })
      }
    }
    return gates
  }

  function placeMonsters(nodes, links, blocked, count, forbidden, mainPath) {
    const mainSet = new Set(mainPath)
    const deadEnds = []
    for (let id = 0; id < nodes.length; id++) {
      const nd = nodes[id]
      if (nd.layer !== 0 || nd.twin !== -1) continue
      if (id < blocked.length && blocked[id]) continue
      if (forbidden.has(id) || mainSet.has(id)) continue
      if (links[id].length === 1) deadEnds.push(id)
    }
    shuffle(deadEnds)
    const picked = []
    const kinds = shuffle(monsterKinds.slice())
    for (const id of deadEnds) {
      if (picked.length >= count) break
      const nx = nodes[id].gx, ny = nodes[id].gy
      const tooClose = picked.some(m => Math.abs(nodes[m.cell].gx - nx) + Math.abs(nodes[m.cell].gy - ny) < 2)
      if (tooClose) continue
      picked.push({
        cell: id,
        kind: kinds[picked.length % kinds.length],
        taunt: monsterTaunts[picked.length % monsterTaunts.length]
      })
    }
    return picked
  }

  function placeCrystals(nodes, links, blocked, cols, rows, count, forbidden, mainPath) {
    const mainSet = new Set(mainPath)
    const deadEnds = []
    const corridors = []
    for (let id = 0; id < nodes.length; id++) {
      const nd = nodes[id]
      if (nd.layer !== 0 || nd.twin !== -1) continue
      if (id < blocked.length && blocked[id]) continue
      if (forbidden.has(id)) continue
      if (links[id].length === 1 && !mainSet.has(id)) deadEnds.push(id)
      else if (links[id].length >= 2) corridors.push(id)
    }
    shuffle(deadEnds)
    shuffle(corridors)
    const crystals = []
    const minDist = Math.max(2, Math.floor((cols + rows) / 7))
    const tooClose = id => {
      const x = nodes[id].gx, y = nodes[id].gy
      return crystals.some(c => Math.abs(nodes[c].gx - x) + Math.abs(nodes[c].gy - y) < minDist)
    }
    const targetBranches = Math.ceil(count * 0.6)
    for (const pool of [deadEnds, corridors]) {
      for (const id of pool) {
        if (crystals.length >= (pool === deadEnds ? targetBranches : count)) break
        if (!tooClose(id)) crystals.push(id)
      }
    }
    for (const id of [...deadEnds, ...corridors]) {
      if (crystals.length >= count) break
      if (!crystals.includes(id)) crystals.push(id)
    }
    return crystals
  }

  // Generate a true Over-Under Weave Floating Sky-Bridge Maze with organic curved coordinates,
  // scenic cosmic void landmarks, dead-end kaiju guardians, laser gates, and collectible crystals.
  function generate(level, portrait = false) {
    const cfg = configs[level] || configs[0]
    let cols = cfg.cols, rows = cfg.rows
    if (portrait) [cols, rows] = [rows, cols]
    const baseTotal = cols * rows
    const { blocked, landmarks } = placeLandmarks(cols, rows, cfg.landmarks, cfg.kinds, portrait)

    // Smoothly warp node coordinates so floating bridges curve organically through space.
    const phase1 = Math.random() * Math.PI * 2
    const phase2 = Math.random() * Math.PI * 2
    const nodes = []
    for (let id = 0; id < baseTotal; id++) {
      const gx = id % cols, gy = Math.floor(id / cols)
      const isEdgeX = gx === 0 || gx === cols - 1
      const isEdgeY = gy === 0 || gy === rows - 1
      const jx = (Math.sin(gy * 0.9 + phase1) * 0.14 + (Math.random() - 0.5) * 0.14) * (isEdgeX ? 0.35 : 1)
      const jy = (Math.cos(gx * 0.85 + phase2) * 0.14 + (Math.random() - 0.5) * 0.14) * (isEdgeY ? 0.35 : 1)
      nodes.push({
        id,
        gx, gy,
        x: Math.max(0.46, Math.min(cols - 0.46, gx + 0.5 + jx)),
        y: Math.max(0.48, Math.min(rows - 0.48, gy + 0.5 + jy)),
        layer: 0,
        twin: -1,
        axis: null
      })
    }

    const links = Array.from({ length: baseTotal }, () => [])
    const visited = new Uint8Array(baseTotal)

    // Pick initial carving seed near the middle so weaves grow outward richly in all directions.
    let seed = -1
    const midX = Math.floor(cols / 2), midY = Math.floor(rows / 2)
    for (let r = 0; r < Math.max(cols, rows) && seed === -1; r++) {
      for (let dy = -r; dy <= r && seed === -1; dy++) {
        for (let dx = -r; dx <= r && seed === -1; dx++) {
          const cx = midX + dx, cy = midY + dy
          if (cx >= 0 && cx < cols && cy >= 0 && cy < rows && !blocked[cy * cols + cx]) {
            seed = cy * cols + cx
          }
        }
      }
    }

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    const active = [seed]
    visited[seed] = 1
    let crossings = 0

    while (active.length) {
      const pickIndex = Math.random() < cfg.branchBias ? randInt(active.length) : active.length - 1
      const id = active[pickIndex]
      const nd = nodes[id]
      if (nd.twin !== -1) {
        active.splice(pickIndex, 1)
        continue
      }

      const normalMoves = []
      const weaveMoves = []

      for (const [dx, dy] of dirs) {
        const nx = nd.gx + dx, ny = nd.gy + dy
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue
        const mid = ny * cols + nx
        if (blocked[mid]) continue

        if (!visited[mid]) {
          normalMoves.push({ to: mid })
          continue
        }

        // Check if we can tunnel cleanly UNDER `mid` to an unvisited cell `far`!
        const midNode = nodes[mid]
        if (midNode.twin !== -1 || links[mid].length !== 2) continue
        const fx = nd.gx + dx * 2, fy = nd.gy + dy * 2
        if (fx < 0 || fx >= cols || fy < 0 || fy >= rows) continue
        const far = fy * cols + fx
        if (blocked[far] || visited[far]) continue

        // Verify `mid`'s two existing links form a straight corridor perpendicular to (dx, dy).
        const [a, b] = links[mid]
        const horizontalTunnel = dx !== 0
        const midIsVertical = horizontalTunnel &&
          nodes[a].gx === nx && nodes[b].gx === nx &&
          Math.abs(nodes[a].gy - nodes[b].gy) === 2
        const midIsHorizontal = !horizontalTunnel &&
          nodes[a].gy === ny && nodes[b].gy === ny &&
          Math.abs(nodes[a].gx - nodes[b].gx) === 2

        if (midIsVertical || midIsHorizontal) {
          weaveMoves.push({ mid, far, axis: horizontalTunnel ? 'h' : 'v' })
        }
      }

      if (!normalMoves.length && !weaveMoves.length) {
        active.splice(pickIndex, 1)
        continue
      }

      const doWeave = weaveMoves.length > 0 && (!normalMoves.length || Math.random() < cfg.weaveBias)
      if (doWeave) {
        const move = weaveMoves[randInt(weaveMoves.length)]
        const midNode = nodes[move.mid]
        const uId = nodes.length
        const uNode = {
          id: uId,
          gx: midNode.gx,
          gy: midNode.gy,
          x: midNode.x,
          y: midNode.y,
          layer: -1, // Underpass passes beneath midNode!
          twin: midNode.id,
          axis: move.axis
        }
        nodes.push(uNode)
        links.push([])

        // Mark midNode as the Overpass above uNode.
        midNode.layer = 1
        midNode.twin = uId
        midNode.axis = move.axis === 'h' ? 'v' : 'h'

        // Connect id <-> uId <-> far
        links[id].push(uId)
        links[uId].push(id, move.far)
        links[move.far].push(uId)
        visited[move.far] = 1
        active.push(move.far)
        crossings++
      } else {
        // Gentle straight-corridor bias creates sweeping sky-bridges and more over-under crossing opportunities.
        let move = normalMoves[randInt(normalMoves.length)]
        if (normalMoves.length > 1 && links[id].length === 1 && Math.random() < 0.55) {
          const prev = nodes[links[id][0]]
          const pdx = nd.gx - prev.gx, pdy = nd.gy - prev.gy
          const straight = normalMoves.find(m => nodes[m.to].gx - nd.gx === pdx && nodes[m.to].gy - nd.gy === pdy)
          if (straight) move = straight
        }
        links[id].push(move.to)
        links[move.to].push(id)
        visited[move.to] = 1
        active.push(move.to)
      }
    }

    // Choose START on an entrance perimeter cell (non-crossing), and GOAL at maximum tree distance!
    const perimeter = []
    for (let id = 0; id < baseTotal; id++) {
      if (blocked[id] || nodes[id].twin !== -1) continue
      const x = nodes[id].gx, y = nodes[id].gy
      if (x === 0 || x === cols - 1 || y === 0 || y === rows - 1) perimeter.push(id)
    }
    // Prefer lower-right / left entrance for dramatic picture-book flow (randomized across entrance edge).
    const startPool = perimeter.filter(id =>
      portrait ? nodes[id].gy >= rows - 2 : (nodes[id].gx === 0 || nodes[id].gy === rows - 1)
    )
    const start = (startPool.length ? startPool : perimeter)[randInt((startPool.length ? startPool : perimeter).length)]

    const { dist, parent } = bfsDistances(links, start)
    let goal = start, maxDist = -1
    const goalPool = perimeter.filter(id => id !== start)
    for (const id of (goalPool.length ? goalPool : nodes.filter(n => n.twin === -1 && n.id < baseTotal && !blocked[n.id]).map(n => n.id))) {
      const d = dist.get(id) ?? -1
      if (d > maxDist) {
        maxDist = d
        goal = id
      }
    }

    // Reconstruct direct tree path from start to goal.
    const mainPath = []
    for (let cur = goal; cur !== -1; cur = parent.get(cur)) mainPath.push(cur)
    mainPath.reverse()

    // Place laser gates/switches, dead-end kaiju guardians, and collectible light crystals.
    const gates = placeGates(nodes, links, start, goal, mainPath, cfg.gates)
    const gateByEdge = new Map(gates.map(g => [g.edge, g]))
    const switchByCell = new Map(gates.map(g => [g.switchCell, g]))

    const forbidden = new Set([start, goal, ...gates.map(g => g.switchCell)])
    const monsters = placeMonsters(nodes, links, blocked, cfg.monsters, forbidden, mainPath)
    const monsterByCell = new Map(monsters.map(m => [m.cell, m]))
    for (const m of monsters) forbidden.add(m.cell)

    const crystals = placeCrystals(nodes, links, blocked, cols, rows, cfg.crystals, forbidden, mainPath)

    // Precompute parent tree toward goal.
    const next = Array(nodes.length).fill(-1)
    const goalTree = bfsDistances(links, goal)
    for (const [id, p] of goalTree.parent.entries()) next[id] = p

    const board = {
      level,
      world: cfg.world,
      mission: cfg.mission,
      cols,
      rows,
      start,
      goal,
      blocked,
      landmarks,
      nodes,
      links,
      next,
      crossings,
      gates,
      gateByEdge,
      switchByCell,
      monsters,
      monsterByCell,
      crystals
    }
    board.optimalSteps = solution(board, start, 0).length - 1
    return board
  }

  // Exact shortest valid path from `from` to `board.goal` respecting locked laser gates.
  function solution(board, from = board.start, unlockedMask = 0) {
    const { links, goal, gateByEdge, switchByCell, nodes } = board
    const total = nodes.length
    const maskCount = 1 << board.gates.length
    const startGate = switchByCell.get(from)
    const initMask = startGate ? (unlockedMask | startGate.bit) : unlockedMask

    const startState = from * maskCount + initMask
    if (from === goal) return [from]

    const prevState = new Int32Array(total * maskCount).fill(-1)
    const seen = new Uint8Array(total * maskCount)
    const queue = [startState]
    seen[startState] = 1

    let endState = -1
    for (let head = 0; head < queue.length; head++) {
      const state = queue[head]
      const mask = state % maskCount
      const cell = (state - mask) / maskCount
      if (cell === goal) {
        endState = state
        break
      }
      for (const n of links[cell]) {
        const gate = gateByEdge.get(edgeKey(cell, n))
        if (gate && !(mask & gate.bit)) continue
        const sw = switchByCell.get(n)
        const nextMask = sw ? (mask | sw.bit) : mask
        const ns = n * maskCount + nextMask
        if (seen[ns]) continue
        seen[ns] = 1
        prevState[ns] = state
        queue.push(ns)
      }
    }
    if (endState === -1) return [from]
    const cells = []
    for (let s = endState; s !== -1; s = prevState[s]) {
      cells.push(Math.floor(s / maskCount))
    }
    cells.reverse()
    return cells
  }

  function journey(board) {
    const history = [board.start]
    const trail = [board.start]
    const crystalSet = new Set(board.crystals)
    let continuous = true
    let bumps = 0
    let unlockedMask = 0
    let collected = new Set()

    function recomputeCollectibles() {
      unlockedMask = 0
      collected = new Set()
      for (const id of history) {
        const sw = board.switchByCell.get(id)
        if (sw) unlockedMask |= sw.bit
        if (crystalSet.has(id)) collected.add(id)
      }
    }
    recomputeCollectibles()

    return {
      history,
      trail,
      get oneStroke() { return continuous },
      get bumps() { return bumps },
      get position() { return history.at(-1) },
      get steps() { return history.length - 1 },
      get distance() { return this.steps * 10 },
      get unlockedMask() { return unlockedMask },
      get collected() { return collected },
      get unlockedCount() {
        let c = 0
        for (const g of board.gates) if (unlockedMask & g.bit) c++
        return c
      },
      interrupt() { continuous = false },
      bump() { continuous = false; bumps++ },
      move(to) {
        const cur = this.position
        if (!board.links[cur]?.includes(to)) {
          this.bump()
          return { ok: false, reason: 'wall' }
        }
        const gate = board.gateByEdge.get(edgeKey(cur, to))
        if (gate && !(unlockedMask & gate.bit)) {
          this.bump()
          return { ok: false, reason: 'gate', gate }
        }
        history.push(to)
        if (to === trail.at(-2)) trail.pop()
        else trail.push(to)

        let unlockedGate = null
        const sw = board.switchByCell.get(to)
        if (sw && !(unlockedMask & sw.bit)) {
          unlockedMask |= sw.bit
          unlockedGate = sw
        }
        let pickedCrystal = false
        if (crystalSet.has(to) && !collected.has(to)) {
          collected.add(to)
          pickedCrystal = true
        }
        const monster = board.monsterByCell.get(to) || null
        return {
          ok: true,
          unlockedGate,
          pickedCrystal,
          monster,
          won: to === board.goal
        }
      },
      undo() {
        if (!this.steps) return false
        this.interrupt()
        history.pop()
        if (this.position === trail.at(-2)) trail.pop()
        else trail.push(this.position)
        recomputeCollectibles()
        return true
      }
    }
  }

  return { configs, levels, generate, solution, journey, neighbors, edgeKey }
})()
if (typeof module !== 'undefined') module.exports = Maze
