// Backup dos saves: baixa tudo de sav/ em um arquivo e restaura em qualquer navegador.
const Saves = (() => {
  const SAV = '/brasfoot/sav/', FORMAT = 'brasfoot-web-saves';
  // Só nomes simples de arquivos que o jogo cria; barra o acesso a outras pastas.
  const validName = n => typeof n === 'string' && /^[^\\/\0]+\.(s22|info|sbck)$/.test(n);
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

  async function names() {
    const db = await req(indexedDB.open('cjFS_/files/'));
    try {
      const keys = await req(db.transaction('files').objectStore('files').getAllKeys());
      return keys.map(String).filter(k => k.startsWith(SAV)).map(k => k.slice(SAV.length)).filter(validName);
    } finally { db.close(); }
  }
  const toB64 = blob => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  const fromB64 = s => Int8Array.from(atob(s), c => c.charCodeAt(0));

  async function pack() {
    const files = {};
    for (const n of await names()) {
      const b = await cjFileBlob('/files' + SAV + n);
      if (!b) throw new Error('não foi possível ler ' + n);
      files[n] = await toB64(b);
    }
    return { format: FORMAT, version: 1, files };
  }
  function parse(text) {
    let d; try { d = JSON.parse(text); } catch { throw new Error('este arquivo não é um backup do Brasfoot'); }
    if (d?.format !== FORMAT || d.version !== 1 || !d.files) throw new Error('este arquivo não é um backup do Brasfoot');
    const e = Object.entries(d.files);
    if (!e.length || !e.every(([n, v]) => validName(n) && typeof v === 'string')) throw new Error('backup vazio ou inválido');
    try { return e.map(([n, v]) => [n, fromB64(v)]); } catch { throw new Error('backup corrompido'); }
  }

  // O Java só pode gravar antes de o jogo abrir: o backup espera aqui até a página recarregar.
  async function pending(mode, fn) {
    const open = indexedDB.open('brasfoot-restaurar');
    open.onupgradeneeded = () => open.result.createObjectStore('p');
    const db = await req(open);
    try {
      const tx = db.transaction('p', mode), r = await req(fn(tx.objectStore('p')));
      if (mode === 'readwrite') await new Promise((ok, no) => { if (tx.error) no(tx.error); tx.oncomplete = ok; tx.onabort = () => no(tx.error); });
      return r;
    } finally { db.close(); }
  }
  const queue = entries => pending('readwrite', s => s.put(entries, 'saves'));
  const queued = () => pending('readonly', s => s.get('saves'));
  const clear = () => pending('readwrite', s => s.delete('saves'));
  async function write(entries) {
    const lib = await cheerpjRunLibrary('');
    const File = await lib.java.io.File, Out = await lib.java.io.FileOutputStream;
    await (await new File('/files' + SAV)).mkdirs();
    for (const [n, data] of entries) {
      const o = await new Out('/files' + SAV + n);
      await o.write(data); await o.close();
    }
  }
  return { names, pack, parse, queue, queued, clear, write };
})();

(() => {
  const $ = id => document.getElementById(id), msg = t => { $('status').textContent = t; };
  const run = f => async e => { try { await f(e); } catch (x) { console.error(x); msg('Não deu certo: ' + (x?.message || x)); } };
  $('baixar').onclick = run(async () => {
    const data = await Saves.pack(), n = Object.keys(data.files).filter(f => f.endsWith('.s22')).length;
    if (!n) return msg('Nenhum save ainda. No jogo, use Opções > Salvar jogo.');
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.href = url; a.download = `brasfoot-saves-${new Date().toLocaleDateString('sv')}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    msg(`Backup baixado: ${n} save(s).`);
  });
  $('restaurar').onclick = () => $('arquivo').click();
  let chosen;
  $('arquivo').onchange = run(async e => {
    const f = e.target.files[0]; if (!f) return;
    const text = await f.text(); e.target.value = '';
    chosen = Saves.parse(text);
    const have = new Set(await Saves.names());
    const games = chosen.map(([n]) => n).filter(n => n.endsWith('.s22')), over = games.filter(n => have.has(n));
    $('detalhe').textContent = `${games.length} save(s) no backup.` +
      (over.length ? ` Vai substituir: ${over.map(n => n.slice(0, -4)).join(', ')}.` : '') +
      ' A página será recarregada e o que não foi salvo no jogo atual será perdido.';
    $('confirmar').showModal();
  });
  $('nao').onclick = () => $('confirmar').close();
  $('sim').onclick = run(async () => { $('confirmar').close(); await Saves.queue(chosen); location.reload(); });
})();
