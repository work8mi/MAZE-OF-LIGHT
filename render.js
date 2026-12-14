'use strict'
function renderer(board, player) {
  const {cols,rows,goal,links} = board
  const base = document.querySelector('#walls')
  const ink = document.querySelector('#ink')
  const box = ink.parentNode
  const ctx = ink.getContext('2d')
  const point = id => [id % cols + .5, Math.floor(id / cols) + .5]
  function resize() {
    const arena = box.parentNode
    const cell = Math.min((arena.clientWidth-12)/cols,(arena.clientHeight-52)/rows)
    const px = Math.ceil(cell * Math.min(devicePixelRatio,3))
    box.style.width = cell*cols+'px'
    box.style.height = cell*rows+'px'
    for (const canvas of [base,ink]) {
      canvas.width = cols*px
      canvas.height = rows*px
      const c = canvas.getContext('2d')
      c.scale(px,px)
      c.lineJoin = c.lineCap = 'round'
    }
    const c = base.getContext('2d')
    c.fillStyle = '#e3c48b'
    c.strokeStyle = '#18396a'
    c.lineWidth = .115
    c.beginPath()
    links.forEach((open,id) => {
      const x = id%cols, y = Math.floor(id/cols)
      c.fillRect(x+.47,y+.47,.06,.06)
      if (x && !open.includes(id-1)) { c.moveTo(x,y); c.lineTo(x,y+1) }
      if (y && !open.includes(id-cols)) { c.moveTo(x,y); c.lineTo(x+1,y) }
    })
    c.stroke()
  }
  function path(ids,color,width,dash=[]) {
    ctx.beginPath()
    ctx.setLineDash(dash)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ids.forEach(id=>ctx.lineTo(...point(id)))
    ctx.stroke()
    ctx.setLineDash([])
  }
  function fill(color,outline='#152143',width=.045) {
    ctx.fillStyle=color
    ctx.fill()
    if (outline) {
      ctx.lineWidth=width
      ctx.strokeStyle=outline
      ctx.stroke()
    }
  }
  function disk(x,y,r,color,outline) {
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    fill(color,outline)
  }
  function draw(answer,hint) {
    ctx.clearRect(0,0,cols,rows)
    path(player.history,'#fc9d58',.11)
    ctx.shadowColor='#ffab00'
    ctx.shadowBlur=8
    path(player.trail,'#ed5025',.23)
    ctx.shadowBlur=0
    path(player.trail,'#ffe440',.105)
    disk(.5,.5,.24,'#39ce90')
    if (answer) path(Maze.solution(board,player.position),'#16769b',.12,[.14,.18])
    if (hint) {
      const to=board.next[player.position]
      const [x,y]=point(to)
      const [a,b]=point(player.position)
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(Math.atan2(y-b,x-a))
      ctx.beginPath()
      ctx.moveTo(-.33,-.11);ctx.lineTo(-.03,-.11);ctx.lineTo(-.03,-.28)
      ctx.lineTo(.31,0);ctx.lineTo(-.03,.28);ctx.lineTo(-.03,.11);ctx.lineTo(-.33,.11)
      ctx.closePath()
      fill('#40e69a')
      ctx.restore()
    }
    ctx.save()
    ctx.translate(...point(goal))
    ctx.beginPath()
    for (let i=0;i<10;i++) {
      const r=i%2?.21:.425, t=i*Math.PI/5
      ctx.lineTo(r*Math.sin(t),-r*Math.cos(t))
    }
    ctx.closePath()
    fill('#ffda12','#bc4210',.06)
    ctx.restore()
    // The explorer's helmet stays inside a single corridor.
    ctx.save()
    ctx.translate(...point(player.position))
    disk(0,0,.402,'#fffaf1')
    ctx.fillStyle='#e6351d'
    ctx.fillRect(-.09,-.38,.18,.24)
    ctx.beginPath()
    ctx.ellipse(0,.065,.32,.257,0,0,Math.PI*2)
    fill('#ffcb88','#192446',.065)
    for (const x of [-.12,.12]) disk(x,.04,.046,'#181a33',null)
    ctx.beginPath();ctx.arc(0,.105,.077,.15,3)
    ctx.lineWidth=.03;ctx.strokeStyle='#221328';ctx.stroke()
    ctx.restore()
  }
  return {resize,draw}
}
