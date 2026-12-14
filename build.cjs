// Bundle the static entry point for sharing as a single offline file.
const fs = require('node:fs')
process.chdir(__dirname)
const read = name => fs.readFileSync(name,'utf8')
function embed(name) {
  const type = name.endsWith('.svg') ? 'svg+xml' : 'webp'
  return 'data:image/'+type+';base64,'+fs.readFileSync(name).toString('base64')
}
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
  .replace(/assets\/[a-z]+\.(?:webp|svg)/g,embed)
  .replace(/<script defer src="(\w+\.js)"><\/script>/g,(_,name)=>
    '<script defer src="data:text/javascript;base64,'+fs.readFileSync(name).toString('base64')+'"></script>')
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/MAZE-OF-LIGHT.html',html)
