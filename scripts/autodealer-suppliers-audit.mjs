import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// Dynamic import of TS via tsx is better; this script is run with tsx.
const { SUPPLIER_PRESETS, CUSTOM_PRESETS } = await import("../src/lib/supplier-presets.ts");

const enabled = [
  "Авто-Альянс",
  "Авто-Евро",
  "Автоконтинент",
  "Автономия",
  "Авторусь логистика",
  "Авторусь ритейл",
  "Автоспутник",
  "Автотрейд",
  "Армтек",
  "ЕвроАвто",
  "Иксора",
  "Маленькая Япония",
  "Микадо",
  "Москворечье",
  "МоТехС",
  "ПартКом",
  "ТИСС",
  "Фаворит",
  "Форум-Авто",
  "Шате-М",
  "Эльбрус",
  "ABSTD",
  "AFD Parts",
  "Autopiter",
  "Berg",
  "Froza",
  "M Parts",
  "Rossko",
  "STparts",
  "VintTop",
];

const aliases = {
  "Авто-Альянс": ["авто альянс", "autoalliance", "avto-alyans", "авто-альянс"],
  "Авто-Евро": ["автоевро", "avtoeuro", "авто-евро", "авто евро"],
  "Автоконтинент": ["автоконтинент", "autokontinent"],
  "Автономия": ["автономия"],
  "Авторусь логистика": ["авторусь логист", "avtorus"],
  "Авторусь ритейл": ["авторусь ритейл", "авторусь", "avtorus"],
  "Автоспутник": ["автоспутник"],
  "Автотрейд": ["автотрейд", "avtotrade"],
  "Армтек": ["armtek", "армтек"],
  "ЕвроАвто": ["евроавто", "euro-auto", "euroauto", "евро авто"],
  "Иксора": ["иксора", "ixora"],
  "Маленькая Япония": ["маленькая япония"],
  "Микадо": ["микадо", "mikado"],
  "Москворечье": ["москворечье"],
  "МоТехС": ["мотехс", "motex", "мотех"],
  "ПартКом": ["партком", "partkom", "part-kom"],
  "ТИСС": ["тисс", "tmparts", "tiss"],
  "Фаворит": ["фаворит", "favorit"],
  "Форум-Авто": ["форум-авто", "forum-auto", "форум авто"],
  "Шате-М": ["шате", "shate"],
  "Эльбрус": ["эльбрус", "elbrus"],
  ABSTD: ["abstd", "абстд"],
  "AFD Parts": ["afd"],
  Autopiter: ["autopiter", "автопитер"],
  Berg: ["berg"],
  Froza: ["froza"],
  "M Parts": ["m parts", "mparts"],
  Rossko: ["rossko", "росско"],
  STparts: ["stparts", "st parts"],
  VintTop: ["vinttop", "винтоп", "vint-top"],
};

function norm(s) {
  return String(s)
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-z0-9а-я]+/g, " ")
    .trim();
}

const all = [...SUPPLIER_PRESETS, ...CUSTOM_PRESETS];
const byKind = {};
for (const p of SUPPLIER_PRESETS) byKind[p.apiKind] = (byKind[p.apiKind] || 0) + 1;

console.log(JSON.stringify({ total: SUPPLIER_PRESETS.length, custom: CUSTOM_PRESETS.length, byKind }, null, 2));
console.log("\nAPI_URL presets:");
for (const p of SUPPLIER_PRESETS.filter((x) => x.apiUrl)) {
  console.log(`- ${p.id} | ${p.apiKind} | ${p.name} | ${p.apiUrl}`);
}

console.log("\nENABLED_MATCH:");
const report = [];
for (const name of enabled) {
  const keys = aliases[name] || [name];
  const hits = all.filter((p) => {
    const blob = norm([p.id, p.name, ...(p.aliases || [])].join(" "));
    return keys.some((k) => blob.includes(norm(k)));
  });
  if (!hits.length) {
    console.log(`MISS | ${name}`);
    report.push({ name, status: "miss" });
  } else {
    const h = hits[0];
    const live = Boolean(h.apiUrl) || h.apiKind === "rossko-soap";
    console.log(
      `HIT  | ${name} -> ${h.id} | ${h.apiKind} | ${live ? h.apiUrl || "rossko" : "FILE_ONLY"} | ${h.name}`,
    );
    report.push({
      name,
      status: "hit",
      id: h.id,
      apiKind: h.apiKind,
      liveCapable: live,
      apiUrl: h.apiUrl || "",
    });
  }
}

const miss = report.filter((r) => r.status === "miss");
const fileOnly = report.filter((r) => r.status === "hit" && !r.liveCapable);
const live = report.filter((r) => r.status === "hit" && r.liveCapable);
console.log("\nSUMMARY");
console.log(JSON.stringify({ miss: miss.length, fileOnly: fileOnly.length, liveCapable: live.length }, null, 2));
