// Conexión con la bóveda de Obsidian a través de servidor.py.
// Solo lectura, más la creación de notas nuevas en inbox/. Sin servidor (archivo abierto con doble clic)
// la app funciona igual, pero sin las notas de la bóveda.
const Boveda = (() => {
  const estado = { disponible: false, nombre: '', destino: 'inbox', notas: [] };

  // Convierte una nota .md en un objeto con la misma forma que los documentos de la app.
  function aDocumento(n) {
    let texto = n.texto.replace(/\r\n/g, '\n');
    let titulo = n.nombre;
    let vence = '';
    const etiquetas = new Set();

    const h1 = /^\s*# +(.+)\n?/.exec(texto);
    if (h1) { titulo = h1[1].trim(); texto = texto.slice(h1[0].length); }

    // Bloque de propiedades entre líneas "---", antes o después del título.
    const bloque = /^\s*---\n([\s\S]*?)\n---\n?/.exec(texto);
    if (bloque) {
      const t = /^title:\s*["']?(.+?)["']?\s*$/m.exec(bloque[1]);
      if (t && !h1) titulo = t[1];
      const v = /^vence:\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(bloque[1]);
      if (v) vence = v[1];
      for (const c of bloque[1].matchAll(/^\s+-\s+([\w\/áéíóúñ-]+)\s*$/gm)) etiquetas.add(c[1]);
      texto = texto.slice(bloque[0].length);
    }
    for (const c of texto.matchAll(/(^|\s)#([a-zA-Záéíóúñ][\w\/áéíóúñ-]*)/g)) etiquetas.add(c[2]);

    // Texto legible: sin almohadillas de encabezado, sin etiquetas sueltas y con los enlaces [[...]] como texto.
    const limpio = texto
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
      .replace(/\[\[([^\]]*)\]\]/g, '$1')
      .replace(/^#{1,6} +/gm, '')
      .replace(/(^|\s)#[a-zA-Záéíóúñ][\w\/áéíóúñ-]*/g, '$1')
      .replace(/[*_`>]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return {
      id: `ob:${n.ruta}`, externo: true, tipo: 'obsidian', vence, venceDetectada: false,
      titulo, texto: limpio, ruta: n.ruta, carpeta: n.carpeta, modificado: n.modificado,
      etiquetas: [...etiquetas],
    };
  }

  async function cargar() {
    if (!Servidor.disponible) { estado.disponible = false; return estado; }
    try {
      const r = await Servidor.pedir('api/boveda/notas');
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      estado.disponible = !!d.conectada;
      estado.nombre = d.nombre || '';
      estado.destino = d.destino || 'inbox';
      estado.notas = (d.notas || []).map(aDocumento).sort((a, b) => b.modificado.localeCompare(a.modificado));
    } catch {
      estado.disponible = false;
      estado.notas = [];
    }
    return estado;
  }

  // Crea una nota en la bóveda. Devuelve { ok, ruta } o { ok: false, error }.
  // Con "idApp" (el id de un documento de la app), pedirla dos veces devuelve la misma nota.
  async function crear({ titulo, texto, tipo, vence, idApp }, { recargar = true } = {}) {
    try {
      const r = await Servidor.pedir('api/boveda/notas', { method: 'POST', body: JSON.stringify({ titulo, texto, tipo, vence, idApp }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return { ok: false, error: d.error || 'No se pudo guardar en Obsidian.' };
      if (recargar) await cargar();
      return { ok: true, ruta: d.ruta };
    } catch {
      return { ok: false, error: 'No se pudo conectar con el servidor local.' };
    }
  }

  // Enlace que abre la nota en la aplicación de Obsidian.
  const enlace = (nota) => `obsidian://open?vault=${encodeURIComponent(estado.nombre)}&file=${encodeURIComponent(nota.ruta.replace(/\.md$/, ''))}`;

  return { estado, cargar, crear, enlace };
})();
