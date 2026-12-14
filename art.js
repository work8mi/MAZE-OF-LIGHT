'use strict'
const Art = (() => {
  const icons = {
    sound: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
    mute: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
    full: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
    exit: 'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    home: 'M2 11L12 2l10 9M5 9v12h5v-7h4v7h5V9',
    pause: 'M7 5h2v14H7zm8 0h2v14h-2z',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v6l4 2',
    steps: 'M6 13c-4-1-3-10 1-10s4 8 3 10zM6 16h4v2q-2 4-4 0zM14 15c-1-4-1-10 3-10s5 9 1 10zM14 18h4v2q-2 4-4 0z',
    undo: 'M9 5 3 11l6 6M4 11h9q8 0 8 9',
    reset: 'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
    hint: 'M9 17q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4zM10 21h4',
    eye: 'M1 12Q12-5 23 12 12 29 1 12ZM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
    shuffle: 'M3 6h3c5 0 7 12 12 12h3l-3-3m0 6 3-3M3 18h3q2 0 4-3m4-6q2-3 4-3h3l-3-3m0 6 3-3',
    rocket: 'M7 13Q10 3 22 2q-1 12-11 15Z M9 9 5 9 1 13 7 14M15 16v4l-4 3-1-6M6 17l-4 5 5-2M17 8a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0',
    fog: 'M12 3a7 7 0 1 0 7 7c0-1-.2-2-.6-2.8A5.5 5.5 0 0 1 12 3z M4 19h16 M7 22h10',
    trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3',
    star: 'M12 2l2.9 6.2L22 9.2l-5 4.8 1.2 7L12 17.6 5.8 21 7 14 2 9.2l7.1-1z',
    lock: 'M6 11h12v9H6z M8 11V8a4 4 0 1 1 8 0v3',
    unlock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 7.6-1.6',
    bolt: 'M13 2 4 14h7l-1 8 10-12h-7z'
  }

  function icon(name) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
  }

  // Vivid vintage sci-fi picture-book cosmic nebula + 3D golden floating bridge palettes.
  const themes = [
    {
      name: '月球能源基地',
      skyTop: '#0b155c',
      skyMid: '#183396',
      skyBot: '#0c1f6e',
      nebulaA: 'rgba(226, 62, 204, 0.42)',
      nebulaB: 'rgba(42, 206, 255, 0.36)',
      nebulaC: 'rgba(130, 82, 255, 0.30)',
      bridgeInk: '#201032',
      bridgeTop: '#fad265',
      bridgeMid: '#e6a036',
      bridgeHi: '#fff6c2',
      bridgeSeam: 'rgba(128, 62, 16, 0.42)',
      cliffDark: '#7a3d14',
      cliffDeep: '#481d0a',
      trailGlow: '#3ef4ff',
      trailOuter: '#ff4226',
      trailInner: '#fff794',
      history: 'rgba(255, 118, 56, 0.50)',
      fogColor: 'rgba(6, 12, 42, 0.91)'
    },
    {
      name: '熔岩星环桥',
      skyTop: '#190b48',
      skyMid: '#311a78',
      skyBot: '#180c4a',
      nebulaA: 'rgba(255, 76, 124, 0.42)',
      nebulaB: 'rgba(255, 174, 56, 0.28)',
      nebulaC: 'rgba(84, 152, 255, 0.32)',
      bridgeInk: '#220c28',
      bridgeTop: '#ffc45c',
      bridgeMid: '#e67c28',
      bridgeHi: '#fff3ba',
      bridgeSeam: 'rgba(132, 42, 18, 0.44)',
      cliffDark: '#7c261d',
      cliffDeep: '#441016',
      trailGlow: '#ffea42',
      trailOuter: '#14d8ff',
      trailInner: '#e8ffff',
      history: 'rgba(54, 214, 255, 0.48)',
      fogColor: 'rgba(18, 7, 34, 0.92)'
    },
    {
      name: '怪兽星域迷宫',
      skyTop: '#071b4d',
      skyMid: '#123e84',
      skyBot: '#092259',
      nebulaA: 'rgba(34, 232, 200, 0.36)',
      nebulaB: 'rgba(166, 78, 255, 0.38)',
      nebulaC: 'rgba(62, 178, 255, 0.30)',
      bridgeInk: '#181130',
      bridgeTop: '#f8da72',
      bridgeMid: '#db9c34',
      bridgeHi: '#fff8c8',
      bridgeSeam: 'rgba(112, 62, 20, 0.42)',
      cliffDark: '#6e401a',
      cliffDeep: '#3d1e0e',
      trailGlow: '#ff64c8',
      trailOuter: '#ff4226',
      trailInner: '#fff899',
      history: 'rgba(255, 122, 62, 0.50)',
      fogColor: 'rgba(5, 18, 38, 0.92)'
    },
    {
      name: '暗星云终极要塞',
      skyTop: '#0d083a',
      skyMid: '#241470',
      skyBot: '#0f0c48',
      nebulaA: 'rgba(255, 62, 182, 0.44)',
      nebulaB: 'rgba(40, 218, 255, 0.40)',
      nebulaC: 'rgba(255, 198, 56, 0.22)',
      bridgeInk: '#170a2e',
      bridgeTop: '#ffe26d',
      bridgeMid: '#ec9c28',
      bridgeHi: '#fffbd1',
      bridgeSeam: 'rgba(124, 52, 24, 0.44)',
      cliffDark: '#7a3820',
      cliffDeep: '#41171a',
      trailGlow: '#2ef2ff',
      trailOuter: '#ff3666',
      trailInner: '#fff9a6',
      history: 'rgba(255, 102, 146, 0.50)',
      fogColor: 'rgba(8, 6, 32, 0.93)'
    }
  ]

  const colors = [
    ['#68dfff', '#0e92ce', '#84d453', '#318347'],
    ['#ffc831', '#e57019', '#fa7542', '#c03526'],
    ['#c18cff', '#7442b8', '#f4cafa', '#7543c0'],
    ['#ff6545', '#b22432', '#ffb528', '#a62029']
  ]

  function planet(id) {
    const [light, dark, accent, line] = colors[id]
    const details = [
      '<path d="M5 13L35 5l3 11-9 4-2 7-9-1-1 7 8 4-1 13-7-4-8-5ZM56 20l-11 6-2 9-8 5 5 9 12-2 8-11Z"/>',
      '<path d="M4 13q20 8 58 2v6Q40 28 4 20ZM6 28q28 8 55 0v7Q34 44 6 35ZM5 41q23 7 55 1v10H5Z"/>',
      '<circle cx="24" cy="19" r="6"/><circle cx="38" cy="25" r="3"/><circle cx="36" cy="47" r="4"/>',
      '<path d="M7 17l21 9 7-11 3 15 18 1-22 7-1 13-8-16-14-3Z"/><circle cx="45" cy="18" r="4"/><circle cx="20" cy="43" r="4"/>'
    ]
    return `<svg aria-hidden="true" viewBox="0 0 68 60" stroke="#201a3a" stroke-width="2.5" stroke-linejoin="round">
    <defs><clipPath id="clip${id}"><circle cx="34" cy="30" r="22"/></clipPath></defs>
    <g transform="rotate(-23 34 30)">
    ${id === 3 ? '<path fill="#ffae15" d="M11 35 1 23l11 1L10 7l14 5L30 1l10 10 14-7-1 12 13-3-10 21Z"/>' : ''}
    <g clip-path="url(#clip${id})" stroke-width="1.2"><circle cx="34" cy="30" r="23" fill="${light}"/>
    <g fill="${accent}" stroke="${line}">${details[id]}</g>
    <path fill="${dark}" opacity=".57" stroke="none" d="M9 31Q42 60 51 10L60 54H10Z"/>
    <path d="M19 24q3-7 12-10" fill="none" stroke="#fff8cf" stroke-width="3" stroke-linecap="round"/></g>
    <circle cx="34" cy="30" r="22" fill="none"/>
    ${id === 2 ? '<path d="M12 24C-29 43 97 43 56 24v4C77 34-8 34 12 28Z" fill="#ffd643" stroke-width="1.8"/>' : ''}</g></svg>`
  }

  // Retro tokusatsu/sci-fi Web Audio synthesizer (zero external assets).
  const sfx = (() => {
    let ctx = null
    let enabled = true
    const scale = [392, 440, 523.25, 587.33, 659.25, 783.99]

    function ensure() {
      if (!enabled || typeof window === 'undefined') return null
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      ctx ??= new AC()
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      return ctx
    }

    function playNote(freq, { dur = 0.1, delay = 0, type = 'triangle', vol = 0.065, slide = null } = {}) {
      const c = ensure()
      if (!c) return
      const now = c.currentTime + delay
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, now)
      if (slide) osc.frequency.exponentialRampToValueAtTime(slide, now + dur)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(vol, now + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
      osc.connect(gain).connect(c.destination)
      osc.start(now)
      osc.stop(now + dur + 0.02)
    }

    return {
      get enabled() { return enabled },
      set enabled(v) { enabled = !!v },
      click(pitch = 520) {
        playNote(pitch, { dur: 0.07, type: 'triangle', vol: 0.055 })
      },
      start() {
        playNote(392, { dur: 0.11, delay: 0, type: 'triangle', vol: 0.07 })
        playNote(523.25, { dur: 0.12, delay: 0.08, type: 'triangle', vol: 0.07 })
        playNote(783.99, { dur: 0.24, delay: 0.16, type: 'sine', vol: 0.08 })
      },
      step(count) {
        const f = scale[count % scale.length]
        playNote(f, { dur: 0.055, type: 'sine', vol: 0.045, slide: f * 1.06 })
      },
      bump() {
        playNote(155, { dur: 0.12, type: 'sawtooth', vol: 0.06, slide: 82 })
      },
      roar() {
        playNote(210, { dur: 0.16, delay: 0, type: 'sawtooth', vol: 0.065, slide: 92 })
        playNote(145, { dur: 0.22, delay: 0.06, type: 'square', vol: 0.045, slide: 68 })
      },
      locked() {
        playNote(220, { dur: 0.09, type: 'square', vol: 0.05, slide: 185 })
        playNote(175, { dur: 0.13, delay: 0.07, type: 'square', vol: 0.05, slide: 130 })
      },
      crystal(collectedCount) {
        const base = 587.33 + Math.min(collectedCount, 6) * 55
        playNote(base, { dur: 0.12, delay: 0, type: 'sine', vol: 0.075 })
        playNote(base * 1.25, { dur: 0.14, delay: 0.065, type: 'triangle', vol: 0.075 })
        playNote(base * 1.5, { dur: 0.22, delay: 0.13, type: 'sine', vol: 0.08 })
      },
      unlock() {
        ;[440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
          playNote(f, { dur: 0.18, delay: i * 0.055, type: 'triangle', vol: 0.075 })
        })
      },
      hint() {
        playNote(880, { dur: 0.11, type: 'sine', vol: 0.06, slide: 1174 })
      },
      win() {
        const fanfare = [
          [523.25, 0.14, 0],
          [659.25, 0.14, 0.11],
          [783.99, 0.14, 0.22],
          [1046.5, 0.26, 0.34],
          [783.99, 0.12, 0.56],
          [1046.5, 0.48, 0.68]
        ]
        for (const [f, dur, delay] of fanfare) {
          playNote(f, { dur, delay, type: 'triangle', vol: 0.085 })
          playNote(f * 0.5, { dur, delay, type: 'sine', vol: 0.04 })
        }
      }
    }
  })()

  return { icon, planet, themes, sfx }
})()
