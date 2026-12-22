// Uso: node empacotar.js <pasta do jogo extraído>. Gera docs/game/assets.{json,bin}.
const fs = require('fs'), path = require('path');
const src = process.argv[2], out = path.join(__dirname, 'docs', 'game');
const index = [], parts = [];
(function walk(rel) {
  for (const e of fs.readdirSync(path.join(src, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!e.name.startsWith('$')) walk(r); }
    else if (!/\.(exe|pdf)$/i.test(e.name)) { const b = fs.readFileSync(path.join(src, r)); index.push([r, b.length]); parts.push(b); }
  }
})('');
fs.writeFileSync(path.join(out, 'assets.bin'), Buffer.concat(parts));
fs.writeFileSync(path.join(out, 'assets.json'), JSON.stringify(index));
console.log(index.length, 'arquivos');
