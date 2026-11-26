import https from 'https'
import fs from 'fs'

const url = 'https://demo.parts-soft.ru/personal_account_3/personal_account_3.js'
const out = new URL('./personal_account_3.js', import.meta.url)

await new Promise((resolve, reject) => {
  https.get(url, (res) => {
    const f = fs.createWriteStream(out)
    res.pipe(f)
    f.on('finish', resolve)
    f.on('error', reject)
  }).on('error', reject)
})

const s = fs.readFileSync(out, 'utf8')
const paths = [...s.matchAll(/path\s*:\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
const hashes = [...s.matchAll(/#\/[a-zA-Z0-9_/-]+/g)].map((m) => m[0])
const uniquePaths = [...new Set(paths)]
const uniqueHashes = [...new Set(hashes)]

const result = { size: s.length, paths: uniquePaths, hashes: uniqueHashes }
fs.writeFileSync(new URL('./lk-routes.json', import.meta.url), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result, null, 2))
