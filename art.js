'use strict'
const Art = (() => {
  const icons = {
    sound:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
    mute:'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
    full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
    exit:'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5',
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    home:'M2 11L12 2l10 9M5 9v12h5v-7h4v7h5V9',
    pause:'M7 5h2v14H7zm8 0h2v14h-2z',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v6l4 2',
    steps:'M6 13c-4-1-3-10 1-10s4 8 3 10zM6 16h4v2q-2 4-4 0zM14 15c-1-4-1-10 3-10s5 9 1 10zM14 18h4v2q-2 4-4 0z',
    undo:'M9 5 3 11l6 6M4 11h9q8 0 8 9',
    reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
    hint:'M9 17q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4zM10 21h4',
    eye:'M1 12Q12-5 23 12 12 29 1 12ZM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
    shuffle:'M3 6h3c5 0 7 12 12 12h3l-3-3m0 6 3-3M3 18h3q2 0 4-3m4-6q2-3 4-3h3l-3-3m0 6 3-3',
    rocket:'M7 13Q10 3 22 2q-1 12-11 15Z M9 9 5 9 1 13 7 14M15 16v4l-4 3-1-6M6 17l-4 5 5-2M17 8a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0'
  }
  function icon(name) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
  }
  const colors = [
    ['#68dfff','#0e92ce','#84d453','#318347'],
    ['#ffc831','#e57019','#fa7542','#c03526'],
    ['#c18cff','#7442b8','#f4cafa','#7543c0'],
    ['#ff6545','#b22432','#ffb528','#a62029']
  ]
  function planet(id) {
    const [light,dark,accent,line] = colors[id]
    const details = [
      '<path d="M5 13L35 5l3 11-9 4-2 7-9-1-1 7 8 4-1 13-7-4-8-5ZM56 20l-11 6-2 9-8 5 5 9 12-2 8-11Z"/>',
      '<path d="M4 13q20 8 58 2v6Q40 28 4 20ZM6 28q28 8 55 0v7Q34 44 6 35ZM5 41q23 7 55 1v10H5Z"/>',
      '<circle cx="24" cy="19" r="6"/><circle cx="38" cy="25" r="3"/><circle cx="36" cy="47" r="4"/>',
      '<path d="M7 17l21 9 7-11 3 15 18 1-22 7-1 13-8-16-14-3Z"/><circle cx="45" cy="18" r="4"/><circle cx="20" cy="43" r="4"/>'
    ]
    return `<svg aria-hidden="true" viewBox="0 0 68 60" stroke="#201a3a" stroke-width="2.5" stroke-linejoin="round">
    <defs><clipPath id="clip${id}"><circle cx="34" cy="30" r="22"/></clipPath></defs>
    <g transform="rotate(-23 34 30)">
    ${id===3?'<path fill="#ffae15" d="M11 35 1 23l11 1L10 7l14 5L30 1l10 10 14-7-1 12 13-3-10 21Z"/>':''}
    <g clip-path="url(#clip${id})" stroke-width="1.2"><circle cx="34" cy="30" r="23" fill="${light}"/>
    <g fill="${accent}" stroke="${line}">${details[id]}</g>
    <path fill="${dark}" opacity=".57" stroke="none" d="M9 31Q42 60 51 10L60 54H10Z"/>
    <path d="M19 24q3-7 12-10" fill="none" stroke="#fff8cf" stroke-width="3" stroke-linecap="round"/></g>
    <circle cx="34" cy="30" r="22" fill="none"/>
    ${id===2?'<path d="M12 24C-29 43 97 43 56 24v4C77 34-8 34 12 28Z" fill="#ffd643" stroke-width="1.8"/>':''}</g></svg>`
  }
  return {icon,planet}
})()
