// Requires playwright-core and a local Chrome installation.
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')

async function run(browser, touch) {
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
    isMobile: touch
  })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href)
  const cdp = await page.context().newCDPSession(page)
  const click = id => page.click('#' + id)
  const read = js => page.evaluate(js)
  const send = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
  const move = ({ x, y }) => touch ? send('touchMove', { x, y }) : page.mouse.move(x, y)
  const down = async point => {
    if (touch) return send('touchStart', point)
    await move(point)
    await page.mouse.down()
  }
  const up = () => touch ? send('touchEnd') : page.mouse.up()

  async function coords() {
    return read(`(() => {
      const r = ink.getBoundingClientRect()
      const { cols, rows, nodes } = board
      const pt = id => ({
        x: r.left + nodes[id].x * r.width / cols,
        y: r.top + nodes[id].y * r.height / rows
      })
      return { path: Maze.solution(board).map(pt) }
    })()`)
  }

  await click('rules')
  await page.click('dialog button')
  await click('records')
  await page.click('dialog button')
  await click('start')

  // Complete all 4 difficulty levels via continuous drag over weave sky-bridges & laser gates
  for (let i = 0; i < 4; i++) {
    await page.selectOption('#difficulty', String(i))
    const { path: solPath } = await coords()
    await down(solPath[0])
    for (const pt of solPath.slice(1)) await move(pt)
    await up()
    const status = await read('[state.mode, player.oneStroke, player.steps, player.distance, player.unlockedCount, board.gates.length, clock(), scrollY]')
    console.log(touch ? 'touch' : 'mouse', i, status)
    assert.deepEqual(status.slice(0, 4), ['won', true, solPath.length - 1, 10 * (solPath.length - 1)])
    assert.equal(status[4], status[5])
    assert.ok(status[6] > 0)
    assert.equal(status[7], 0)
    await page.click('dialog button')
    assert.equal(await read('state.round'), 2)
  }

  assert.deepEqual(errors, [])
  await page.close()
}

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try { await Promise.all([run(browser, false), run(browser, true)]) }
  finally { await browser.close() }
})()
