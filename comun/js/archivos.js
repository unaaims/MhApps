// Archivos adjuntos de Documentos (PDF, Word, PowerPoint, imágenes, .txt…), guardados SOLO en este dispositivo.
//
// Por qué no van en el estado: el estado vive en localStorage (unos 5 MB por sitio, y solo texto) y se sincroniza
// entero con el PC cada pocos segundos. Un PDF de 2 MB lo llenaría enseguida. Los archivos van a IndexedDB, la base
// de datos del navegador, que guarda binario (ArrayBuffer) y admite cientos de MB.
//
// En el estado solo queda la «ficha» del documento (título, tipo, vencimiento y { archivo: { nombre, mime, tamano } }).
// La ficha sí se sincroniza; el contenido no. Por eso otro dispositivo puede ver la ficha de un archivo que no tiene:
// para llevarlo, «Descargar datos» incluye los archivos y «Cargar datos» los restaura.
//
// Cada cuenta tiene los suyos: la clave de cada archivo es «ámbito|app|id», con ámbito = 'c:<usuario>' o 'invitado'.
// Con cuenta, el contenido se guarda CIFRADO con la clave de la cuenta (AES-GCM, ver cuentas.js), igual que el estado.
const Archivos = (() => {
  const BD = 'mvo-archivos';
  const ALMACEN = 'archivos';
  const MAX_BYTES = 25 * 1024 * 1024;   // 25 MB por archivo: de sobra para un PDF o un Word, y la copia sigue manejable
  let presentes = new Set();            // ids con archivo en este dispositivo (para pintar de forma síncrona)
  let listo = false;

  const ambito = () => (Cuentas.enCuenta ? `c:${Cuentas.usuario}` : 'invitado');
  const prefijo = (a = ambito()) => `${a}|${Datos.APP}|`;
  const clave = (id) => prefijo() + id;

  function abrirBD() {
    return new Promise((resolver, rechazar) => {
      const p = indexedDB.open(BD, 1);
      p.onupgradeneeded = () => p.result.createObjectStore(ALMACEN);
      p.onsuccess = () => resolver(p.result);
      p.onerror = () => rechazar(p.error);
    });
  }

  // Una transacción: «accion» recibe el almacén y devuelve la petición cuyo resultado interesa.
  async function enBD(modo, accion) {
    const base = await abrirBD();
    return new Promise((resolver, rechazar) => {
      const t = base.transaction(ALMACEN, modo);
      const p = accion(t.objectStore(ALMACEN));
      t.oncomplete = () => { base.close(); resolver(p?.result); };
      t.onerror = () => { base.close(); rechazar(t.error); };
      t.onabort = () => { base.close(); rechazar(t.error || new Error('Sin espacio en el dispositivo')); };
    });
  }

  // Claves de un ámbito: IDBKeyRange con «￿» al final recoge todas las que empiezan por el prefijo.
  const rango = (p) => IDBKeyRange.bound(p, `${p}￿`);
  const claves = (p = prefijo()) => enBD('readonly', (s) => s.getAllKeys(rango(p)));

  // Al arrancar: qué archivos hay aquí. Devuelve una promesa; mientras tanto, presente() dice que no.
  async function iniciar() {
    try {
      const p = prefijo();
      presentes = new Set((await claves(p)).map((k) => k.slice(p.length)));
    } catch { presentes = new Set(); }
    listo = true;
    return presentes;
  }

  const presente = (id) => presentes.has(id);

  // Guarda el contenido (Blob o File). Con cuenta, cifrado.
  async function guardar(id, blob) {
    if (blob.size > MAX_BYTES) throw new Error(`«${blob.name || 'El archivo'}» pesa más de ${Util.tamano(MAX_BYTES)}.`);
    const bytes = await blob.arrayBuffer();
    const registro = Cuentas.enCuenta
      ? { cifrado: true, datos: await Cuentas.cifrarBytes(bytes) }
      : { cifrado: false, datos: bytes };
    await enBD('readwrite', (s) => s.put(registro, clave(id)));
    presentes.add(id);
  }

  // Devuelve el contenido como Blob (descifrado), o null si no está en este dispositivo.
  async function leer(id, mime = 'application/octet-stream') {
    const r = await enBD('readonly', (s) => s.get(clave(id)));
    if (!r) { presentes.delete(id); return null; }
    const bytes = r.cifrado ? await Cuentas.descifrarBytes(r.datos) : r.datos;
    return new Blob([bytes], { type: mime });
  }

  async function borrar(id) {
    await enBD('readwrite', (s) => s.delete(clave(id)));
    presentes.delete(id);
  }

  // Borra los archivos de este ámbito que ya no tiene ningún documento (se borró aquí o en otro dispositivo).
  // No se llama al borrar, sino al arrancar y al cargar datos: así «Deshacer» recupera también el archivo.
  async function limpiar(documentos) {
    const vivos = new Set(documentos.filter((d) => d.archivo).map((d) => d.id));
    const p = prefijo();
    const sobran = (await claves(p)).filter((k) => !vivos.has(k.slice(p.length)));
    if (sobran.length) await enBD('readwrite', (s) => { sobran.forEach((k) => s.delete(k)); });
    sobran.forEach((k) => presentes.delete(k.slice(p.length)));
    return sobran.length;
  }

  // Al quitar una cuenta del dispositivo se van también sus archivos (de las dos apps).
  async function borrarCuenta(usuario) {
    const p = `c:${usuario}|`;
    const todas = await enBD('readonly', (s) => s.getAllKeys(rango(p)));
    if (todas.length) await enBD('readwrite', (s) => { todas.forEach((k) => s.delete(k)); });
  }

  // «Llevar mis datos» al crear una cuenta: los archivos sin cuenta (de las dos apps) pasan a la cuenta, cifrados.
  async function llevarACuenta(usuario, cifrar) {
    const p = 'invitado|';
    const todas = await enBD('readonly', (s) => s.getAllKeys(rango(p)));
    for (const k of todas) {
      const r = await enBD('readonly', (s) => s.get(k));
      if (!r) continue;
      const datos = r.cifrado ? r.datos : await cifrar(r.datos);
      await enBD('readwrite', (s) => { s.put({ cifrado: true, datos }, `c:${usuario}|${k.slice(p.length)}`); s.delete(k); });
    }
  }

  // ----- Copia («Descargar datos» / «Cargar datos») -----
  // Los archivos van en el mismo .json, en base64 y SIN cifrar, como el resto de la copia.
  const aBase64 = async (blob) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binario = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binario);
  };
  const deBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  async function paraCopia(documentos) {
    const copia = {};
    for (const d of documentos) {
      if (!d.archivo || !presente(d.id)) continue;
      const blob = await leer(d.id, d.archivo.mime);
      if (blob) copia[d.id] = await aBase64(blob);
    }
    return copia;
  }

  async function desdeCopia(copia) {
    let n = 0;
    for (const [id, b64] of Object.entries(copia || {})) {
      if (typeof b64 !== 'string' || !/^[\w-]{1,60}$/.test(id)) continue;
      try { await guardar(id, new Blob([deBase64(b64)])); n += 1; } catch { /* uno dañado no impide los demás */ }
    }
    return n;
  }

  return {
    MAX_BYTES, iniciar, presente, guardar, leer, borrar, limpiar, borrarCuenta, llevarACuenta, paraCopia, desdeCopia,
    get listo() { return listo; },
  };
})();
