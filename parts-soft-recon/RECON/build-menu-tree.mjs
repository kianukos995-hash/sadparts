import fs from "fs"

const v = JSON.parse(fs.readFileSync(new URL("./admin-menu-pages.json", import.meta.url), "utf8"))
const menu = v.menu || []
let cur = "TOP"
const sections = {}
for (const i of menu) {
  if (i.section || i.h === "#") {
    cur = i.t
    if (!sections[cur]) sections[cur] = []
    continue
  }
  if (!sections[cur]) sections[cur] = []
  const h = (i.h || "").replace("https://demo-admin.parts-soft.ru", "")
  if (cur === "Расширенные" && /web_services\/\d+/.test(h)) continue
  sections[cur].push({ t: i.t, h })
}
fs.writeFileSync(new URL("./admin-menu-tree.json", import.meta.url), JSON.stringify(sections, null, 2))
console.log(Object.fromEntries(Object.entries(sections).map(([k, a]) => [k, a.length])))
