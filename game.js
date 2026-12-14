'use strict'
const $ = id => document.getElementById(id)
const ink = $('ink'), dialog = $('popup')
const state = {level:0, round:1, mode:'home', sound:true}
let board, player, view, pointer, audio

function tone(freq, length=.1, delay=0) {
  if (!state.sound || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state==='suspended') audio.resume()
  const oscillator=audio.createOscillator(), gain=audio.createGain()
  const start=audio.currentTime+delay
  oscillator.frequency.value=freq
  gain.gain.setValueAtTime(.07,start)
  gain.gain.exponentialRampToValueAtTime(.0001,start+length)
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(start)
  oscillator.stop(start+length)
}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=Art.icon(i.dataset.icon))
function toggleIcon(id,icon,label) {
  $(id).innerHTML=Art.icon(icon)
  $(id).setAttribute('aria-label',label)
  $(id).title=label
}
toggleIcon('sound','sound','关闭音效')
$('sound').onclick=()=>{
  state.sound=!state.sound
  toggleIcon('sound',state.sound?'sound':'mute',state.sound?'关闭音效':'开启音效')
  tone(660)
}
$('full').hidden=!document.fullscreenEnabled
toggleIcon('full','full','全屏')
document.onfullscreenchange=()=>toggleIcon('full',document.fullscreenElement?'exit':'full',document.fullscreenElement?'退出全屏':'全屏')
$('full').onclick=async()=>{
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { $('full').hidden=true }
}
function choose(level) {
  state.level=level
  $('difficulty').value=level
  Array.from($('choices').children).forEach((b,i)=>b.setAttribute('aria-pressed',i===level))
}
Maze.levels.forEach((label,i)=>{
  const b=document.createElement('button')
  b.innerHTML=Art.planet(i)+'<b>'+label+'</b>'
  b.onclick=()=>{choose(i);tone(390+i*90)}
  $('choices').append(b)
  $('difficulty').add(new Option(label,i))
})
choose(0)

function modal(title,html,actions) {
  const content=$('content')
  content.innerHTML='<h3>'+title+'</h3>'+html
  for (const [label,fn] of actions) {
    const b=document.createElement('button')
    b.textContent=label
    b.className=content.querySelector('button')?'secondary':'primary'
    b.onclick=()=>{dialog.close();fn()}
    content.append(b)
  }
  dialog.showModal()
}
$('rules').onclick=()=>modal('游戏规则',
  '<p><b>寻找出口</b><br>按住 START 的小英雄，沿通道拖到 GOAL 的金星。松手后可以从英雄所在处继续。</p>'+
  '<p><b>一笔挑战</b><br>全程不松手、不撞墙、不离开棋盘。走错可原路折返。撤销或中途暂停会结束一笔挑战，重来可重新挑战。</p>'+
  '<p><b>冒险成绩</b><br>首次按住英雄开始计时，每走一格计一步（10 米）。提示显示下一步，答案显示剩余路线，使用后会在成绩中标明。</p>',
  [['知道了',()=>{}]])

function clock() {
  return state.elapsed+(state.since==null?0:performance.now()-state.since)
}
function format(ms) {
  const sec=Math.floor(ms/1000)
  return [Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':')
}
function stopClock() {
  state.elapsed=clock()
  state.since=null
}
setInterval(()=>{if(state.since!=null) $('time').textContent=format(clock())},150)
// Show the player's neighborhood clear of the finger on narrow touch boards.
function updateLens() {
  const lens=$('lens')
  const rect=ink.getBoundingClientRect()
  const size=rect.width/board.cols
  lens.hidden=!pointer?.touch || size>=40
  if(lens.hidden) return
  const x=player.position%board.cols+.5
  const y=Math.floor(player.position/board.cols)+.5
  const left=rect.left+size*x
  const top=rect.top+size*y
  lens.style.left=Math.min(innerWidth-118,Math.max(8,left-55))+'px'
  lens.style.top=(top>180?top-170:top+60)+'px'
  const ctx=lens.getContext('2d')
  const width=board.cols*60, height=board.rows*60
  ctx.clearRect(0,0,240,240)
  ctx.fillStyle='#fff2c8'
  ctx.fillRect(120-x*60,120-y*60,width,height)
  for(const layer of [$('walls'),ink]) {
    ctx.drawImage(layer,120-x*60,120-y*60,width,height)
  }
}
function guide({blocked=false, missed=false}={}) {
  const target=$('target')
  let message='按住小英雄，沿通道拖到金星'
  if(missed) message='点击不会移动，按住小英雄拖动'
  else if(blocked) message='移回小英雄身上，再沿通道拖动'
  else if(pointer) message='保持按住，沿通道拖到金星'
  else if(player.steps) message='再次按住小英雄，继续拖动'
  if($('instruction').textContent!==message) $('instruction').textContent=message
  $('guide').classList.toggle('attention',missed||blocked)
  ink.classList.toggle('dragging',!!pointer)
  target.hidden=state.mode!=='play' || (!!pointer && !blocked)
  if(target.hidden) return
  const x=player.position%board.cols, y=Math.floor(player.position/board.cols)
  target.style.width=100/board.cols+'%'
  target.style.left=100*(x+.5)/board.cols+'%'
  target.style.top=100*(y+.5)/board.rows+'%'
  // Only demonstrate the start's single open passage. Never reveal later turns.
  const gesture=$('gesture')
  gesture.toggleAttribute('hidden',!!pointer || !!player.steps || state.hint || state.answer)
  if(missed) {
    for(const animation of gesture.getAnimations()) animation.currentTime=0
  }
  const distance=ink.clientWidth/board.cols*.83+'px'
  gesture.style.setProperty('--dx',board.next[0]===1?distance:'0px')
  gesture.style.setProperty('--dy',board.next[0]===1?'0px':distance)
}
function paint(missed=false) {
  view.draw(state.answer,state.hint)
  $('steps').textContent=player.steps
  updateLens()
  const blocked=pointer && cell(pointer.pos)!==player.position
  guide({blocked,missed})
  $('stroke').classList.toggle('blocked',!!blocked)
  $('stroke').textContent=blocked?'回到英雄处':player.oneStroke?'✦ 一笔挑战':'普通闯关'
  $('undo').disabled=!player.steps
  $('answer').setAttribute('aria-pressed',state.answer)
  $('answer').querySelector('span').textContent=state.answer?'隐藏':'答案'
}
function resize() {
  if (state.mode==='home') return
  view.resize()
  paint()
}
new ResizeObserver(resize).observe($('arena'))
function reset() {
  pointer=null
  $('lens').hidden=true
  Object.assign(state,{mode:'play',elapsed:0,since:null,answer:false,hint:false,help:false})
  player=Maze.journey(board)
  view=renderer(board,player)
  $('time').textContent='00:00'
  resize()
}
function start(level=state.level,round=1) {
  choose(level)
  state.round=round
  $('level').textContent='第 '+round+' 关'
  document.body.classList.add('playing')
  $('home').hidden=true
  $('play').hidden=false
  board=Maze.generate(level,innerWidth<innerHeight)
  reset()
  tone(523);tone(784,.2,.1)
}
function home() {
  pointer=null
  $('lens').hidden=true
  stopClock()
  state.mode='home'
  document.body.classList.remove('playing')
  $('play').hidden=true
  $('home').hidden=false
}
$('start').onclick=()=>start()
$('back').onclick=home
$('reset').onclick=()=>{reset();tone(420)}
$('shuffle').onclick=()=>start(state.level,state.round)
$('difficulty').onchange=e=>start(+e.target.value)
$('undo').onclick=()=>{player.undo();state.hint=false;paint()}
$('hint').onclick=()=>{state.hint=state.help=true;paint();tone(880)}
$('answer').onclick=()=>{state.answer=!state.answer;state.help=true;paint()}

function resume() {
  state.mode='play'
  if (state.running) state.since=performance.now()
  guide()
}
function pause() {
  if (state.mode!=='play') return
  state.running=state.since!=null
  if (state.running) player.interrupt()
  pointer=null
  $('lens').hidden=true
  stopClock()
  state.mode='paused'
  paint()
  modal('冒险暂停','第 '+state.round+' 关 · '+Maze.levels[state.level]+' · '+format(clock()),
    [['继续冒险',resume],['重新开始',reset],['返回首页',home]])
}
$('pause').onclick=pause
document.onvisibilitychange=()=>{if(document.hidden) pause()}
dialog.oncancel=e=>{
  if (state.mode==='won') e.preventDefault()
  if (state.mode==='paused') resume()
}
document.onkeydown=e=>{
  if (e.key==='Escape' && !dialog.open && state.mode==='play') {e.preventDefault();pause()}
}
function win() {
  stopClock()
  pointer=null
  $('lens').hidden=true
  state.mode='won'
  $('time').textContent=format(clock())
  const actions=[['再玩一次',()=>start(state.level,state.round+1)]]
  if(state.level<3) actions.push(['挑战更高难度 · '+Maze.levels[state.level+1],()=>start(state.level+1,state.round+1)])
  actions.push(['返回首页',home])
  const score=[['用时',format(clock())+'.'+Math.floor(clock()%1000/100)],['步数',player.steps],['路程',player.distance+' 米']]
  modal('恭喜通关！','<div class="result">'+(player.oneStroke?'★ 一笔通关 ★':'成功抵达光的出口')+'</div><dl>'+
    score.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+
    '</dl>最短路线 '+(Maze.solution(board).length-1)+' 步 · '+(state.help?'使用了辅助':'独立完成'),actions)
  for(let i=0;i<55;i++) {
    const piece=document.createElement('i')
    piece.className='confetti'
    piece.style.cssText='left:'+Math.random()*94+'%;--color:'+['#fb4320','#ffca19','#1bd9ca','#e88cfa'][i%4]+';animation-delay:'+Math.random()*.7+'s'
    piece.onanimationend=()=>piece.remove()
    $('content').append(piece)
  }
  ;[523,659,784,1046].forEach((n,i)=>tone(n,.4,.14*i))
}

function locationOnBoard(e) {
  const rect=ink.getBoundingClientRect()
  return {
    x:(e.clientX-rect.left)*board.cols/rect.width,
    y:(e.clientY-rect.top)*board.rows/rect.height
  }
}
function cell({x,y}) {
  if(x<0||y<0||x>=board.cols||y>=board.rows) return -1
  return Math.floor(y)*board.cols+Math.floor(x)
}
ink.onpointerdown=e=>{
  if(pointer||state.mode!=='play'||e.button!==0) return
  const pos=locationOnBoard(e)
  if(cell(pos)!==player.position) {
    guide({missed:true})
    return
  }
  ink.setPointerCapture(e.pointerId)
  pointer={id:e.pointerId,pos,touch:e.pointerType==='touch',moved:false}
  guide()
  updateLens()
  state.since??=performance.now()
}
// Visit grid boundaries in segment order, even when a fast swipe skips many cells.
// After a collision the pointer must come back to the explorer before moving on.
function trace(to) {
  const from=pointer.pos
  pointer.pos=to
  if(cell(from)!==player.position) return
  const dx=to.x-from.x, dy=to.y-from.y
  const sx=Math.sign(dx),sy=Math.sign(dy)
  let x=Math.floor(from.x), y=Math.floor(from.y)
  const endX=Math.floor(to.x), endY=Math.floor(to.y)
  while(x!==endX||y!==endY) {
    const tx=x===endX?Infinity:(x+(sx>0)-from.x)/dx
    const ty=y===endY?Infinity:(y+(sy>0)-from.y)/dy
    if(tx<ty) x+=sx
    else y+=sy
    pointer.moved=true
    if(!player.move(cell({x,y}))) {tone(148);return}
    state.hint=false
    if(player.position===board.goal) {win();return}
  }
}
function drag(e) {
  if(pointer?.id!==e.pointerId) return
  const before=player.steps, blocked=cell(pointer.pos)!==player.position
  for(const sample of e.getCoalescedEvents?.()||[]) {
    trace(locationOnBoard(sample))
    if(!pointer) break
  }
  if(pointer) trace(locationOnBoard(e))
  if(before!==player.steps || blocked!==(cell(locationOnBoard(e))!==player.position)) {
    paint()
    if(pointer && before!==player.steps) tone(410+player.steps%5*36,.052)
  }
}
ink.onpointermove=e=>{
  if(pointer) drag(e)
  else if(e.pointerType==='mouse') ink.classList.toggle('ready',cell(locationOnBoard(e))===player.position)
}
function release(e) {
  if(pointer?.id!==e.pointerId) return
  if(e.type==='pointerup') drag(e)
  if(!pointer) return
  const tapped=e.type==='pointerup' && !pointer.moved
  pointer=null
  $('lens').hidden=true
  player.interrupt()
  paint(tapped)
}
ink.onpointerup=ink.onpointercancel=ink.onlostpointercapture=release
ink.oncontextmenu=e=>e.preventDefault()
