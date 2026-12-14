'use strict'
const Maze = (() => {
  const levels = ['简单', '中等', '困难', '极限']
  function neighbors(id, cols, rows) {
    const cells = []
    if (id % cols) cells.push(id - 1)
    if (id % cols !== cols - 1) cells.push(id + 1)
    if (id >= cols) cells.push(id - cols)
    if (id < cols * (rows - 1)) cells.push(id + cols)
    return cells
  }

  // A spanning tree gives every cell exactly one simple route to the goal.
  function generate(level, portrait = false) {
    let [cols, rows] = [[10,7],[14,10],[19,13],[25,17]][level]
    if (portrait) [cols, rows] = [rows, cols]
    const goal = cols * rows - 1
    const links = Array.from({length: goal+1}, () => [])
    const stack = [0]
    while (stack.length) {
      const id = stack.at(-1)
      const options = neighbors(id,cols,rows).filter(n => !links[n].length)
      if (!options.length) { stack.pop(); continue }
      const n = options[Math.floor(Math.random()*options.length)]
      links[id].push(n)
      links[n].push(id)
      stack.push(n)
    }
    const next = Array(goal+1).fill(-1)
    const queue = [goal]
    for (const id of queue) {
      for (const n of links[id]) {
        if (n === next[id]) continue
        next[n] = id
        queue.push(n)
      }
    }
    return {cols, rows, links, goal, next}
  }
  function solution(board, from = 0) {
    const cells = []
    for (let i = from; i !== -1; i = board.next[i]) cells.push(i)
    return cells
  }
  function journey(board) {
    const history = [0], trail = [0]
    let continuous = true
    return {
      history, trail,
      get oneStroke() {return continuous},
      get position() {return history.at(-1)},
      get steps() {return history.length - 1},
      get distance() {return this.steps * 10},
      interrupt() {continuous = false},
      move(to) {
        if (!board.links[this.position].includes(to)) {
          this.interrupt()
          return false
        }
        history.push(to)
        if (to === trail.at(-2)) trail.pop()
        else trail.push(to)
        return true
      },
      undo() {
        if (this.steps) {
          this.interrupt()
          history.pop()
          if (this.position === trail.at(-2)) trail.pop()
          else trail.push(this.position)
        }
      }
    }
  }
  return {levels, generate, solution, journey, neighbors}
})()
if (typeof module !== 'undefined') module.exports = Maze
