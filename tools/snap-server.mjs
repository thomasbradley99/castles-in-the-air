// Dev-only: receives a PNG POSTed by tools/preview.html?portrait and saves it.
//   node tools/snap-server.mjs out.png
import http from 'node:http'
import fs from 'node:fs'
const out = process.argv[2]
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Private-Network', 'true')
  res.setHeader('Access-Control-Allow-Headers', '*')
  if (req.method !== 'POST') return res.end()
  const chunks = []
  req.on('data', c => chunks.push(c))
  req.on('end', () => { fs.writeFileSync(out, Buffer.concat(chunks)); console.log('saved', out); res.end('ok') })
}).listen(5199, () => console.log('listening 5199'))
