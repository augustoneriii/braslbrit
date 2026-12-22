// Cada navegador tem seu próprio /files/ (IndexedDB): arquivos e saves são por jogador.
const DIR = '/files/brasfoot', MARK = DIR + '/instalado-v2.txt';
const BASE = location.pathname.replace(/[^/]*$/, '');
const CP = ['brasfoot', 'kryo-4.0.2', 'minlog-1.3.0', 'objenesis-2.1', 'reflectasm-1.10.1-shaded']
  .map(n => `/app${BASE}game/${n}.jar`).join(':');
const status = t => { document.getElementById('status').textContent = t; };

async function install() {
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ': HTTP ' + r.status); return r; };
  const [index, bin] = await Promise.all([
    get('game/assets.json').then(r => r.json()), get('game/assets.bin').then(r => r.arrayBuffer())]);
  const lib = await cheerpjRunLibrary('');
  const File = await lib.java.io.File, Out = await lib.java.io.FileOutputStream;
  const dirs = new Set();
  let pos = 0, n = 0;
  for (const [name, size] of index) {
    const full = DIR + '/' + name, dir = full.slice(0, full.lastIndexOf('/'));
    const data = new Int8Array(bin, pos, size).slice();
    pos += size;
    if (!dirs.has(dir)) { await (await new File(dir)).mkdirs(); dirs.add(dir); }
    // Nunca sobrescreve o que pertence ao jogador.
    const mine = name === 'options.bcf' || name.startsWith('sav/');
    if (!mine || !await (await new File(full)).exists()) {
      const o = await new Out(full);
      await o.write(data);
      await o.close();
    }
    if (++n % 25 === 0) status(`Preparando o jogo (só na primeira vez): ${Math.round(100 * n / index.length)}%`);
  }
  await (await new File(MARK)).createNewFile();
}

(async () => {
  try {
    await cheerpjInit({ version: 8, javaProperties: ['user.dir=' + DIR, 'user.language=pt', 'user.country=BR'] });
    const ok = await cjFileBlob(MARK).then(b => !!b, () => false);
    if (!ok) {
      navigator.storage?.persist?.();
      const t = performance.now(); await install();
      console.log('instalado em ms', performance.now() - t);
      location.reload(); return;
    }
    const restore = await Saves.queued();
    if (restore) {
      status('Restaurando saves…');
      await Saves.write(restore); await Saves.clear();
      location.reload(); return;
    }
    status('Seus saves ficam guardados neste navegador.');
    const g = document.getElementById('game');
    cheerpjCreateDisplay(-1, -1, g);
    const code = await cheerpjRunMain('best.h2', CP);
    status(`O jogo foi encerrado (código ${code}). Recarregue a página para voltar.`);
  } catch (e) { console.error(e); status('Erro ao iniciar: ' + (e?.message || e)); }
})();
