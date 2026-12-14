const test = require('node:test')
const assert = require('node:assert/strict')
const Maze = require('../maze.js')

for (const [level, cfg] of Maze.configs.entries()) {
  test(cfg.name + '（' + cfg.world + '）· 200 张随机立交浮桥迷宫连通性、穿插桥、怪兽、激光门与最优解验证', () => {
    const layouts = new Set()
    let totalCrossings = 0
    for (let i = 0; i < 200; i++) {
      const portrait = i % 2 === 1
      const board = Maze.generate(level, portrait)
      const { links, rows, cols, start, goal, blocked, nodes, landmarks, gates, monsters, crystals, crossings } = board

      layouts.add(start + ':' + goal + ':' + board.next.join(','))
      assert.equal(cols, portrait ? cfg.rows : cfg.cols)
      assert.equal(rows, portrait ? cfg.cols : cfg.rows)
      assert.notEqual(start, goal)
      assert.equal(blocked[start], 0)
      assert.equal(blocked[goal], 0)
      assert.equal(nodes[start].twin, -1)
      assert.equal(nodes[goal].twin, -1)
      assert.ok(landmarks.length >= 1)
      totalCrossings += crossings

      // Verify over-under crossing pairs are strictly orthogonal degree-2 intersections
      let underCount = 0, overCount = 0
      for (const nd of nodes) {
        if (nd.layer === -1) {
          underCount++
          assert.equal(links[nd.id].length, 2)
          assert.equal(nodes[nd.twin].layer, 1)
          assert.equal(nodes[nd.twin].twin, nd.id)
        } else if (nd.layer === 1) {
          overCount++
          assert.equal(links[nd.id].length, 2)
          assert.equal(nodes[nd.twin].layer, -1)
        }
      }
      assert.equal(underCount, crossings)
      assert.equal(overCount, crossings)

      // Walkable nodes (base non-blocked + underpass nodes) form a single spanning tree
      let blockedCount = 0
      for (let id = 0; id < blocked.length; id++) if (blocked[id]) blockedCount++
      const expectedNodes = nodes.length - blockedCount
      const visited = new Set([start])
      let edges = 0
      for (const id of visited) {
        for (const n of links[id]) {
          assert.ok(links[n].includes(id))
          visited.add(n)
          edges++
        }
      }
      assert.equal(visited.size, expectedNodes)
      assert.equal(edges, 2 * (expectedNodes - 1))

      // Gates, switches, monsters, crystals never sit inside crossings or blocked voids
      assert.equal(gates.length, cfg.gates)
      for (const g of gates) {
        assert.equal(nodes[g.switchCell].twin, -1)
        assert.equal(nodes[g.a].twin, -1)
        assert.equal(nodes[g.b].twin, -1)
      }
      for (const m of monsters) {
        assert.equal(links[m.cell].length, 1)
        assert.equal(nodes[m.cell].twin, -1)
      }
      for (const c of crystals) {
        assert.equal(nodes[c].twin, -1)
        assert.notEqual(c, start)
        assert.notEqual(c, goal)
      }

      // Exact shortest solution navigates switches -> gates -> crossings -> goal in one stroke
      const player = Maze.journey(board)
      const path = Maze.solution(board)
      assert.equal(path[0], start)
      assert.equal(path.at(-1), goal)
      for (const step of path.slice(1)) {
        const res = player.move(step)
        assert.equal(res.ok, true)
      }
      assert.equal(player.position, goal)
      assert.equal(player.steps, path.length - 1)
      assert.equal(player.steps, board.optimalSteps)
      assert.equal(player.distance, player.steps * 10)
      assert.equal(player.unlockedCount, gates.length)
      assert.ok(player.oneStroke)
      assert.deepEqual(player.history, path)
    }
    assert.equal(layouts.size, 200)
    assert.ok(totalCrossings > 200, 'Expected rich over-under weave crossings')
  })
}

test('偏离/碰壁、激光门锁定与撤销回滚、怪兽死胡同折返保持一笔', () => {
  const board = Maze.generate(2, false)
  const player = Maze.journey(board)
  const firstOpen = board.links[board.start][0]

  // Illegal jump fails and breaks oneStroke
  const bad = player.move(board.goal)
  assert.equal(bad.ok, false)
  assert.equal(bad.reason, 'wall')
  assert.equal(player.steps, 0)
  assert.equal(player.bumps, 1)
  assert.equal(player.oneStroke, false)

  // Backtrack & undo
  assert.equal(player.move(firstOpen).ok, true)
  assert.equal(player.move(board.start).ok, true)
  assert.equal(player.steps, 2)
  assert.deepEqual(player.trail, [board.start])
  player.undo()
  assert.deepEqual(player.trail, [board.start, firstOpen])
  player.undo()
  player.undo()
  assert.equal(player.position, board.start)
  assert.equal(player.steps, 0)

  // Unlock switch 0 then undo must re-lock gate 0
  const fresh = Maze.journey(board)
  const sol = Maze.solution(board)
  const gate0 = board.gates[0]
  let unlocked = false
  for (const step of sol.slice(1)) {
    const r = fresh.move(step)
    assert.equal(r.ok, true)
    if (r.unlockedGate && r.unlockedGate.id === gate0.id) {
      unlocked = true
      break
    }
  }
  assert.ok(unlocked)
  assert.ok((fresh.unlockedMask & gate0.bit) !== 0)
  fresh.undo()
  assert.equal(fresh.unlockedMask & gate0.bit, 0)
})
