const test = require('node:test')
const assert = require('node:assert/strict')
const Maze = require('../maze.js')

for (const [level,name] of Maze.levels.entries()) {
  test(name+' · 200 张随机地图的连通性、唯一解和逐步通关', () => {
    const layouts = new Set()
    for(let i=0;i<200;i++) {
      const board=Maze.generate(level,i%2)
      const {links,rows,cols,next,goal}=board
      layouts.add(next.join(','))
      assert.equal(goal,rows*cols-1)
      const visited=new Set([0])
      let edges=0
      for(const id of visited) {
        const adjacent=Maze.neighbors(id,cols,rows)
        for(const n of links[id]) {
          assert.ok(adjacent.includes(n))
          assert.ok(links[n].includes(id))
          visited.add(n)
          edges++
        }
      }
      assert.equal(visited.size,rows*cols)
      assert.equal(edges,2*goal)
      const player=Maze.journey(board)
      const path=Maze.solution(board)
      for(const cell of path.slice(1)) assert.ok(player.move(cell))
      assert.equal(player.position,goal)
      assert.equal(player.steps,path.length-1)
      assert.equal(player.distance,player.steps*10)
      assert.ok(player.oneStroke)
      assert.deepEqual(player.history,path)
    }
    assert.equal(layouts.size,200)
  })
}
test('碰壁、折返与撤销',()=>{
  const board=Maze.generate(1)
  const player=Maze.journey(board)
  const first=board.next[0]
  assert.equal(player.move(first===1?board.cols:1),false)
  assert.equal(player.steps,0)
  assert.equal(player.oneStroke,false)
  player.move(first)
  player.move(0)
  assert.equal(player.steps,2)
  assert.deepEqual(player.trail,[0])
  player.undo()
  assert.deepEqual(player.trail,[0,first])
  player.undo()
  player.undo()
  assert.equal(player.position,0)
  assert.equal(player.steps,0)
})
