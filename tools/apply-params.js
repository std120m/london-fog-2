// Записать числа из подбора в engine.js: node tools/apply-params.js '{"gHp":16,...}'
const fs = require('fs'), path = require('path');
const f = path.join(__dirname, '../public/engine.js'); let s = fs.readFileSync(f, 'utf8');
const v = JSON.parse(process.argv[2]);
const card = (k, val) => { const re = new RegExp(`(${k}:\\s*\\{[^}]*?val: )\\d+`); if (!re.test(s)) throw new Error('карта ' + k); s = s.replace(re, `$1${val}`); };
const rule = (k, val) => { const re = new RegExp(`(const RULES = \\{[^}]*?\\b${k}: )[^,} ]+`); if (!re.test(s)) throw new Error('правило ' + k); s = s.replace(re, `$1${val}`); };
for (const [k, x] of Object.entries(v)) {
  if (k === 'gHp') s = s.replace(/(id: 'griffin', name: 'Гриффин', hero: true, hp: )\d+/, `$1${x}`);
  else if (k === 'jHp') s = s.replace(/(id: 'jekyll', name: 'Джекил', hero: true, hp: )\d+/, `$1${x}`);
  else if (['poker', 'void', 'slip', 'ihand', 'hcane', 'trample', 'fury', 'facade', 'method', 'door'].includes(k)) card(k, x);
  else rule(k, x);
}
fs.writeFileSync(f, s);
console.log('записано');
