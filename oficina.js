/* =====================================================================
   SYAPH360 · Atención en oficina con código QR
   - Visitante (sin cuenta): escanea el QR, escoge torre, apartamento y
     motivo, recibe un turno y ve en vivo cuándo lo atienden; al final
     califica la atención.
   - Residente con cuenta: el QR lo reconoce y solo toca el motivo.
   - Administración: fila del día, atención, resultado, seguimientos
     con fecha de compromiso, indicadores y cartel del QR.
   - Consejo y portería: consultan la fila y los indicadores.
   ===================================================================== */

Object.assign(ICONS, {
  atencion: '<path d="M4 21v-2a4 4 0 014-4h3"/><circle cx="9" cy="8" r="4"/><path d="M16 14h5v7h-5zM18.5 17.5h.01"/>',
  misatenciones: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'
});
VISTAS_VIVAS.push('atencion', 'misatenciones');
SIN_NAV.push('oficina', 'turno');

const MOTIVOS_OF = [
  ['Pagos y cartera', '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>'],
  ['Paz y salvo', '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 14l2 2 4-4"/>'],
  ['PQRS o queja', '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'],
  ['Reservas', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ['Mudanza', '<path d="M2 7h11v9H2zM13 10h4l3 3v3h-7z"/><circle cx="6" cy="18" r="1.6"/><circle cx="16.5" cy="18" r="1.6"/>'],
  ['Otro motivo', '<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>']
];
const RELACIONES = ['Propietario', 'Arrendatario', 'Otro'];
const RESULTADOS_OF = ['Resuelto', 'Requiere seguimiento', 'Se radicó PQRS'];
const chipOf = { 'En espera': 'warn', 'En atención': 'info', 'Atendido': 'ok', 'No se presentó': '' };
const icoOf = m => `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(MOTIVOS_OF.find(x => x[0] === m) || MOTIVOS_OF[5])[1]}</svg>`;
const urlOficina = tok => location.origin + location.pathname + '#oficina-' + tok;
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const minutos = (a, b) => Math.max(0, Math.round(((b ? new Date(b) : new Date()) - new Date(a)) / 60000));
const durTxt = m => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
const estrellas = n => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
const codUni = a => (a.unidades && a.unidades.codigo) || [a.torre && 'T' + a.torre, a.apto].filter(Boolean).join(' · ') || 'Sin unidad';

/* ---------- entrada por el QR ---------- */
const tokenDeHash = () => { const m = /^#oficina-([0-9a-f]{16,64})$/i.exec(location.hash); return m ? m[1] : null; };
const _arrancarOf = arrancar;
arrancar = async function () {
  const tok = tokenDeHash();
  if (tok && CONFIG_OK) {
    const { data } = await sb.auth.getSession();
    if (!data.session) { history.replaceState(null, '', location.pathname); return abrirOficina(tok); }
  }
  return _arrancarOf();
};
const _rutaQROf = rutaQR;
rutaQR = async function () {
  const tok = tokenDeHash();
  if (!tok) return _rutaQROf();
  history.replaceState(null, '', location.pathname);
  const c = await sb.from('conjuntos').select('id').eq('oficina_token', tok).maybeSingle();
  const de = c.data ? S.ctxs.filter(x => x.conjunto_id === c.data.id) : [];
  const gest = ['admin', 'porteria', 'consejo'].map(r => de.find(x => x.rol === r)).find(Boolean);
  if (gest) { setCtx(gest); go('atencion'); return true; }
  const res = de.find(x => x.rol === 'residente');
  if (res) setCtx(res);
  abrirOficina(tok);
  return true;
};
window.addEventListener('hashchange', () => { const tok = tokenDeHash(); if (!tok) return; if (S.user) rutaQR(); else { history.replaceState(null, '', location.pathname); abrirOficina(tok); } });

function abrirOficina(tok) {
  const t = lsGet('c360_turno');
  if (t && t.token === tok && t.fecha === HOY()) return go('turno', { token: tok, id: t.id });
  go('oficina', { token: tok });
}

/* ---------- encabezado: la página pública va sin barra ---------- */
const _headerOf = header;
header = function () {
  _headerOf();
  if (['oficina', 'turno'].includes(S.view)) { const t = $('top'); if (t) t.hidden = true; }
};

async function cabeceraOficina(tok) {
  const info = await q(sb.rpc('oficina_info', { p_token: tok }));
  if (!info) return { info: null, html: '' };
  let logo = '';
  if (info.logo) { const u = await sb.storage.from('soportes').createSignedUrl(info.logo, 3600); if (u.data) logo = u.data.signedUrl; }
  return { info, html: `<div class="of-head">${logo ? `<img src="${logo}" alt="Logo de ${esc(info.nombre)}" class="of-logo">` : `<div class="of-logo of-ini">${esc(info.nombre.slice(0, 1))}</div>`}<div><h2>${esc(info.nombre)}</h2><div class="sub">Oficina de administración</div></div></div>` };
}

/* ---------- formulario público ---------- */
V.oficina = async () => {
  const tok = S.sub.token;
  const { info, html: cab } = await cabeceraOficina(tok);
  if (!info) return `<div class="of-card"><h2>Código no válido</h2><p class="sub">Este código QR ya no funciona. Pide en la administración el código actualizado.</p></div>`;
  const yo = { ...(lsGet('c360_visitante') || {}), ...(S.sub.b || {}) };
  const res = S.ctx && R();
  const rel = S.sub.rel || yo.relacion || 'Propietario';
  const conDatos = S.sub.datos || yo.nombre;
  return `<div class="of-wrap"><div class="of-card">${cab}
    <h1 class="of-h1">Registra tu visita</h1>
    <form id="of-form" class="stack" style="gap:14px" onsubmit="return false">
      ${res ? `<div class="alert">Apto <b>${esc(S.ctx.unidad_codigo || '')}</b> · ${esc((S.user.user_metadata || {}).nombre || S.user.email)}</div>`
        : `<div class="two"><div><label class="of-lbl" for="of-t">Torre</label><input id="of-t" name="torre" inputmode="numeric" placeholder="Ej. 2" value="${esc(yo.torre || '')}" autocomplete="off"></div>
          <div><label class="of-lbl" for="of-a">Apartamento</label><input id="of-a" name="apto" inputmode="numeric" placeholder="Ej. 501" value="${esc(yo.apto || '')}" autocomplete="off"></div></div>`}
      <div class="seg of-seg" role="group" aria-label="Eres">${RELACIONES.map(r => `<button type="button" data-act="relOf" data-v="${r}" aria-pressed="${rel === r}">${r}</button>`).join('')}</div>
      <input type="hidden" name="relacion" value="${rel}">
      ${!res ? (conDatos || rel === 'Otro' ? `<div class="two"><div><label class="of-lbl" for="of-n">Tu nombre</label><input id="of-n" name="nombre" value="${esc(yo.nombre || '')}" autocomplete="name"></div><div><label class="of-lbl" for="of-c">Celular</label><input id="of-c" name="telefono" type="tel" value="${esc(yo.telefono || '')}" autocomplete="tel"></div></div>`
        : `<button type="button" class="linkbtn" data-act="datosOf" style="align-self:flex-start">+ Agregar mi nombre y celular (opcional)</button>`) : ''}
      <div class="of-lbl" style="margin-top:4px">¿A qué viniste? Toca una opción</div>
      <div class="of-grid">${MOTIVOS_OF.map(([m]) => `<button type="button" class="of-tile" data-act="registrarOf" data-v="${m}">${icoOf(m)}<span>${m}</span></button>`).join('')}</div>
      ${info.en_espera ? `<div class="sub" style="text-align:center">${info.en_espera} ${info.en_espera === 1 ? 'persona está' : 'personas están'} esperando en este momento.</div>` : ''}
      <p class="sub" style="text-align:center;margin:0">La próxima vez solo tendrás que tocar el motivo.</p>
    </form></div></div>`;
};

/* ---------- pantalla del turno ---------- */
V.turno = async () => {
  const { token: tok, id } = S.sub;
  const [{ info, html: cab }, e] = await Promise.all([cabeceraOficina(tok), q(sb.rpc('estado_atencion', { p_id: id, p_token: tok }))]);
  if (!e || !info) { lsSet('c360_turno', null); return `<div class="of-card"><h2>Turno no encontrado</h2><button class="btn" data-act="otraVisita">Registrar una visita</button></div>`; }
  const cuerpo = e.estado === 'En espera' ? `<div class="of-estado warn">En espera</div><p class="of-msg">${e.antes ? `Hay <b>${e.antes}</b> ${e.antes === 1 ? 'persona' : 'personas'} antes que tú.` : '<b>Eres el siguiente.</b>'} Te avisamos aquí mismo cuando sea tu turno.</p>`
    : e.estado === 'En atención' ? `<div class="of-estado info">Es tu turno</div><p class="of-msg">Acércate a la oficina${e.atendido_nombre ? '. Te atiende <b>' + esc(e.atendido_nombre) + '</b>' : ''}.</p>`
    : e.estado === 'Atendido' ? `<div class="of-estado ok">Atendido</div>${e.resultado ? `<p class="of-msg">${esc(e.resultado)}</p>` : ''}
        ${e.calificacion ? `<p class="of-msg">Gracias por calificarnos: <span class="of-stars">${estrellas(e.calificacion)}</span></p>` : `<form class="stack" data-form="calificarOf" style="gap:10px;margin-top:6px"><div class="of-lbl" style="text-align:center">¿Cómo te atendimos?</div>
          <div class="of-rate" role="radiogroup" aria-label="Calificación">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="cal" value="${n}" required><span aria-hidden="true">★</span><span class="sr">${n} estrellas</span></label>`).join('')}</div>
          <textarea name="comentario" rows="2" placeholder="Comentario (opcional)"></textarea><button class="btn" type="submit">Enviar calificación</button></form>`}`
    : `<div class="of-estado">No se presentó</div><p class="of-msg">Si aún necesitas atención, registra una nueva visita.</p>`;
  return `<div class="of-wrap"><div class="of-card">${cab}
    <div class="of-turno"><span>Tu turno</span><b>${String(e.turno).padStart(2, '0')}</b><span>${esc(e.motivo)}</span></div>
    ${cuerpo}
    <button class="btn ghost" data-act="otraVisita" style="width:100%;margin-top:14px">Registrar otra visita</button></div></div>`;
};
AFTER.turno = () => {
  clearInterval(S.relojOf);
  S.relojOf = setInterval(async () => {
    if (S.view !== 'turno') return clearInterval(S.relojOf);
    if (document.querySelector('form[data-form="calificarOf"]')) return;
    const prev = S.sub.ultimo;
    const e = await sb.rpc('estado_atencion', { p_id: S.sub.id, p_token: S.sub.token });
    if (!e.data) return;
    const firma = e.data.estado + e.data.antes;
    if (firma !== prev) {
      if (prev && e.data.estado === 'En atención') { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (x) { } }
      S.sub.ultimo = firma; render();
    }
  }, 8000);
};

/* ---------- administración: fila, seguimiento e indicadores ---------- */
V.atencion = async () => {
  const hace30 = addDays(HOY(), -30);
  const rango = S.sub.r || 'hoy';
  const desde = rango === 'hoy' ? HOY() : rango === '7' ? addDays(HOY(), -7) : hace30;
  const [conj, lista, segs] = await Promise.all([
    q(sb.from('conjuntos').select('nombre, oficina_token').eq('id', C()).single()),
    q(sb.from('atenciones').select('*, unidades(codigo)').eq('conjunto_id', C()).gte('fecha', hace30).order('created_at', { ascending: false }).limit(1000)),
    q(sb.from('atenciones').select('*, unidades(codigo)').eq('conjunto_id', C()).eq('resultado', 'Requiere seguimiento').is('seguimiento_cerrado_at', null).order('seguimiento_fecha'))
  ]);
  const hoy = lista.filter(a => a.fecha === HOY());
  const fila = hoy.filter(a => a.estado === 'En espera' || a.estado === 'En atención').sort((a, b) => a.turno - b.turno);
  const atendHoy = hoy.filter(a => a.estado === 'Atendido');
  const esperas = atendHoy.filter(a => a.inicio_at).map(a => minutos(a.created_at, a.inicio_at));
  const cals = lista.filter(a => a.calificacion);
  const prom = cals.length ? cals.reduce((s, a) => s + a.calificacion, 0) / cals.length : null;
  const uniIds = [...new Set(fila.filter(a => a.unidad_id && ['Pagos y cartera', 'Paz y salvo'].includes(a.motivo)).map(a => a.unidad_id))];
  const saldos = uniIds.length && W() ? await q(sb.from('v_saldos').select('unidad_id, saldo').in('unidad_id', uniIds)) : [];
  const saldoDe = id => { const s = saldos.find(x => x.unidad_id === id); return s ? Number(s.saldo) : null; };
  const hist = lista.filter(a => a.fecha >= desde && (!S.sub.m || a.motivo === S.sub.m));
  const porMotivo = MOTIVOS_OF.map(([m]) => [m, lista.filter(a => a.motivo === m).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  const maxM = Math.max(1, ...porMotivo.map(x => x[1]));

  const tarjetaFila = a => {
    const s = a.unidad_id ? saldoDe(a.unidad_id) : null;
    return `<div class="card of-fila ${a.estado === 'En atención' ? 'activa' : ''}"><div class="row" style="align-items:flex-start;gap:12px">
      <div class="of-num">${String(a.turno).padStart(2, '0')}</div>
      <div class="grow"><div class="row"><h3>${esc(a.motivo)}</h3><span class="chip ${chipOf[a.estado]}">${a.estado}</span></div>
        <div class="sub">${esc(codUni(a))} · ${esc(a.relacion.toLowerCase())}${a.nombre ? ' · ' + esc(a.nombre) : ''}${a.telefono ? ` · <a href="tel:${esc(a.telefono)}">${esc(a.telefono)}</a>` : ''}</div>
        <div class="sub">${a.estado === 'En espera' ? 'Esperando hace ' + durTxt(minutos(a.created_at)) : 'En atención hace ' + durTxt(minutos(a.inicio_at || a.created_at))}${a.atendido_nombre && a.estado === 'En atención' ? ' · ' + esc(a.atendido_nombre) : ''}</div>
        ${s !== null ? `<div style="margin-top:6px">${s > 0 ? `<span class="chip bad">Saldo pendiente ${fmt(s)}</span>` : `<span class="chip ok">Al día${a.motivo === 'Paz y salvo' ? ': puede recibir paz y salvo' : ''}</span>`}</div>` : ''}
        ${a.unidad_id === null && (a.torre || a.apto) ? '<div class="sub" style="margin-top:4px">⚠ No encontramos esa unidad entre las cargadas.</div>' : ''}
      </div></div>
      ${W() && a.estado === 'En espera' ? `<div class="row" style="gap:8px;justify-content:flex-start;margin-top:10px"><button class="btn sm" data-act="atenderOf" data-id="${a.id}">Atender</button><button class="btn sm ghost" data-act="noVinoOf" data-id="${a.id}" data-confirm="¿Marcar que no se presentó?">No se presentó</button></div>` : ''}
      ${W() && a.estado === 'En atención' ? `<form class="form mt" data-form="finalizarOf" data-id="${a.id}" style="border-top:1px solid var(--line);padding-top:10px">
        <div class="two"><div><label>Resultado</label><select name="resultado" data-chg="resultadoOf">${RESULTADOS_OF.map(r => `<option>${r}</option>`).join('')}</select></div>
        <div class="of-seg-fecha" hidden><label>Responder a más tardar</label><input name="seguimiento_fecha" type="date" min="${HOY()}" value="${addDays(HOY(), 3)}"></div></div>
        <div><label>Qué se hizo o se acordó</label><textarea name="nota" rows="2" placeholder="${a.motivo === 'Paz y salvo' ? 'Ej. Se entregó paz y salvo' : a.motivo === 'Mudanza' ? 'Ej. Mudanza autorizada el sábado 8 a.m. a 12 m.' : 'Ej. Se explicó el estado de cuenta'}"></textarea></div>
        <div class="row" style="gap:8px;justify-content:flex-start;flex-wrap:wrap"><button class="btn" type="submit">Finalizar atención</button>${a.motivo === 'PQRS o queja' ? '<button type="button" class="btn ghost" data-act="tab" data-v="pqrs">Abrir PQRS</button>' : a.motivo === 'Reservas' ? '<button type="button" class="btn ghost" data-act="tab" data-v="reservas">Abrir reservas</button>' : a.motivo === 'Pagos y cartera' ? '<button type="button" class="btn ghost" data-act="tab" data-v="cartera">Abrir cartera</button>' : ''}</div></form>` : ''}
    </div>`;
  };

  return `<div class="stack">
    <div class="row"><h2>Atención en oficina</h2>${W() ? `<button class="btn sm ghost" data-act="sub" data-k="qr" data-v="${S.sub.qr ? '' : '1'}" data-keep="1">${S.sub.qr ? 'Ocultar QR' : 'QR de la oficina'}</button>` : ''}</div>
    ${S.sub.qr && W() ? `<div class="card of-cartel"><div class="of-cartel-in">
        <div class="of-cartel-t">${esc(conj.nombre)}</div><div class="of-cartel-s">Oficina de administración</div>
        <div id="of-qr" class="of-qrbox" data-url="${esc(urlOficina(conj.oficina_token))}"></div>
        <div class="of-cartel-h">¿Viniste a la oficina?</div><div class="of-cartel-p">Escanea este código con la cámara del celular, escoge tu motivo y recibe tu turno.</div></div>
      <div class="row noprint" style="gap:8px;flex-wrap:wrap;justify-content:center;margin-top:12px"><button class="btn sm" data-act="imprimirCartel">Imprimir cartel</button><button class="btn sm ghost" data-act="copiarOf" data-v="${esc(urlOficina(conj.oficina_token))}">Copiar enlace</button><button class="btn sm ghost danger-t" data-act="nuevoTokenOf" data-confirm="El cartel actual dejará de servir.">Cambiar código</button></div>
      <p class="sub noprint" style="text-align:center;margin:8px 0 0">Pégalo en la puerta de la oficina y en portería. Funciona sin descargar nada ni crear cuenta.</p></div>` : ''}
    <div class="kpis">
      <div class="kpi"><div class="v">${fila.filter(a => a.estado === 'En espera').length}</div><div class="l">En espera ahora</div></div>
      <div class="kpi"><div class="v">${atendHoy.length}</div><div class="l">Atendidos hoy de ${hoy.length}</div></div>
      <div class="kpi"><div class="v">${esperas.length ? durTxt(Math.round(esperas.reduce((s, x) => s + x, 0) / esperas.length)) : '—'}</div><div class="l">Espera promedio hoy</div></div>
      <div class="kpi"><div class="v">${prom ? prom.toFixed(1) + ' ★' : '—'}</div><div class="l">Satisfacción (30 días, ${cals.length} ${cals.length === 1 ? 'voto' : 'votos'})</div></div>
    </div>
    <div class="card"><div class="row"><h2>Fila de hoy</h2><span class="sub">Se actualiza sola</span></div></div>
    ${fila.map(tarjetaFila).join('') || `<div class="card sub">No hay nadie esperando. ${W() ? 'Cuando alguien escanee el QR de la oficina, aparece aquí con su turno y te llega el aviso.' : ''}</div>`}
    ${segs.length ? `<div class="card"><div class="row"><h2>Seguimientos pendientes</h2><span class="chip ${segs.some(a => a.seguimiento_fecha < HOY()) ? 'bad' : 'warn'}">${segs.length}</span></div><div class="list" style="margin-top:6px">
      ${segs.map(a => { const venc = a.seguimiento_fecha && a.seguimiento_fecha < HOY(); return `<div class="item"><div class="grow"><div class="row"><h3>${esc(codUni(a))} · ${esc(a.motivo)}</h3><span class="chip ${venc ? 'bad' : 'warn'}">${venc ? 'Venció' : 'Vence'} ${a.seguimiento_fecha ? fecha(a.seguimiento_fecha) : ''}</span></div>
        <div class="sub">${fecha(a.fecha)} · turno ${a.turno}${a.nombre ? ' · ' + esc(a.nombre) : ''}${a.telefono ? ` · <a href="tel:${esc(a.telefono)}">${esc(a.telefono)}</a>` : ''}${a.nota ? '<br>' + nl(a.nota) : ''}</div>
        ${W() ? `<form class="row mt" data-form="cerrarSegOf" data-id="${a.id}" style="gap:6px"><input name="nota" placeholder="Cómo se resolvió" required style="flex:1;min-width:0"><button class="btn sm" type="submit">Cerrar</button></form>` : ''}</div></div>`; }).join('')}</div></div>` : ''}
    ${porMotivo.length ? `<div class="card"><h2>Motivos de visita · 30 días</h2><div class="stack" style="gap:8px;margin-top:8px">${porMotivo.map(([m, n]) => `<div><div class="row sub"><span>${esc(m)}</span><b class="mono">${n}</b></div><div class="of-bar"><i style="width:${Math.round(100 * n / maxM)}%"></i></div></div>`).join('')}</div></div>` : ''}
    <div class="card"><div class="row" style="flex-wrap:wrap;gap:8px"><h2>Historial</h2><div class="row" style="gap:6px">${[['hoy', 'Hoy'], ['7', '7 días'], ['30', '30 días']].map(([k, l]) => `<button class="btn sm ${rango === k ? '' : 'ghost'}" data-act="sub" data-k="r" data-v="${k}" data-keep="1">${l}</button>`).join('')}</div></div>
      ${porMotivo.length > 1 ? `<div class="row mt" style="gap:6px;flex-wrap:wrap;justify-content:flex-start"><button class="btn sm ${S.sub.m ? 'ghost' : ''}" data-act="sub" data-k="m" data-v="" data-keep="1">Todos</button>${porMotivo.map(([m]) => `<button class="btn sm ${S.sub.m === m ? '' : 'ghost'}" data-act="sub" data-k="m" data-v="${esc(m)}" data-keep="1">${esc(m)}</button>`).join('')}</div>` : ''}
      <div class="list" style="margin-top:6px">${hist.slice(0, 150).map(a => `<div class="item"><div class="grow"><div class="row"><h3>${esc(codUni(a))} · ${esc(a.motivo)}</h3><span class="chip ${chipOf[a.estado]}">${a.resultado || a.estado}</span></div>
        <div class="sub">${fecha(a.fecha)} · turno ${a.turno} · ${new Date(a.created_at).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}${a.inicio_at ? ' · esperó ' + durTxt(minutos(a.created_at, a.inicio_at)) : ''}${a.fin_at && a.inicio_at ? ' · atención ' + durTxt(minutos(a.inicio_at, a.fin_at)) : ''}${a.atendido_nombre ? ' · ' + esc(a.atendido_nombre) : ''}${a.calificacion ? ` · <span class="of-stars">${estrellas(a.calificacion)}</span>` : ''}${a.nota ? '<br>' + nl(a.nota) : ''}${a.comentario ? '<br><i>“' + esc(a.comentario) + '”</i>' : ''}</div></div></div>`).join('') || '<div class="sub" style="padding-top:6px">Sin visitas en este periodo.</div>'}</div></div>
  </div>`;
};
AFTER.atencion = () => {
  const el = $('of-qr');
  if (el && window.QRCode) new QRCode(el, { text: el.dataset.url, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M });
  clearInterval(S.relojAt);
  S.relojAt = setInterval(() => { if (S.view !== 'atencion') return clearInterval(S.relojAt); if (!document.activeElement || !document.activeElement.closest('form')) render(); }, 30000);
};

/* ---------- residente: mis visitas a la oficina ---------- */
V.misatenciones = async () => {
  const lista = await q(sb.from('atenciones').select('*').eq('unidad_id', U()).order('created_at', { ascending: false }).limit(50));
  return `<div class="stack"><h2>Mis visitas a la oficina</h2>
    <div class="card sub">Cada vez que vas a la administración y registras tu visita con el código QR, aquí queda lo que se atendió y lo que quedó pendiente.</div>
    ${lista.map(a => `<div class="card"><div class="row"><h3>${esc(a.motivo)}</h3><span class="chip ${a.resultado === 'Requiere seguimiento' && !a.seguimiento_cerrado_at ? 'warn' : chipOf[a.estado]}">${a.resultado === 'Requiere seguimiento' ? (a.seguimiento_cerrado_at ? 'Seguimiento cerrado' : 'En seguimiento') : a.resultado || a.estado}</span></div>
      <div class="sub">${fecha(a.fecha)} · turno ${a.turno}${a.atendido_nombre ? ' · te atendió ' + esc(a.atendido_nombre) : ''}</div>
      ${a.nota ? `<p style="margin:6px 0 0">${nl(a.nota)}</p>` : ''}
      ${a.seguimiento_fecha && !a.seguimiento_cerrado_at ? `<div class="sub" style="margin-top:4px">La administración te responde a más tardar el <b>${fecha(a.seguimiento_fecha)}</b>.</div>` : ''}
      ${a.seguimiento_nota ? `<p class="sub" style="margin:6px 0 0"><b>Respuesta:</b> ${nl(a.seguimiento_nota)}</p>` : ''}</div>`).join('') || '<div class="card sub">Aún no tienes visitas registradas.</div>'}</div>`;
};

/* ---------- menús ---------- */
const _masOf = V.mas;
V.mas = async () => (await _masOf()).replace('<h2>Más</h2>', `<h2>Más</h2><button class="card navcard" data-act="tab" data-v="atencion"><div class="ico">${svg('atencion')}</div><div class="grow"><h3>Atención en oficina</h3><div class="sub">Turnos por QR, seguimiento y satisfacción</div></div><span class="sub">›</span></button>`);
const _rmasOf = V.rmas;
V.rmas = async () => (await _rmasOf()).replace('<h2>Más</h2>', `<h2>Más</h2><button class="card navcard" data-act="tab" data-v="misatenciones"><div class="ico">${svg('misatenciones')}</div><div class="grow"><h3>Mis visitas a la oficina</h3><div class="sub">Lo que se atendió y lo que quedó pendiente</div></div><span class="sub">›</span></button>`);
if (V.porteria) {
  const _porOf = V.porteria;
  V.porteria = async () => {
    const [base, n] = await Promise.all([_porOf(), sb.from('atenciones').select('id', { count: 'exact', head: true }).eq('conjunto_id', C()).eq('fecha', HOY()).eq('estado', 'En espera')]);
    return (n.count ? `<button class="card navcard" data-act="tab" data-v="atencion"><div class="ico">${svg('atencion')}</div><div class="grow"><h3>${n.count} ${n.count === 1 ? 'persona espera' : 'personas esperan'} en la oficina</h3><div class="sub">Ver la fila de atención</div></div><span class="sub">›</span></button>` : '') + base;
  };
}

/* ---------- acciones ---------- */
function borradorOf() {
  const f = $('of-form'); if (!f) return;
  const b = {}; ['torre', 'apto', 'nombre', 'telefono'].forEach(n => { if (f.elements[n]) b[n] = f.elements[n].value; });
  S.sub.b = { ...(S.sub.b || {}), ...b };
}
Object.assign(ACT, {
  registrarOf: async (d, b) => {
    const f = $('of-form'); if (!f) return;
    const res = S.ctx && R();
    const val = n => (f.elements[n] ? f.elements[n].value.trim() : '');
    const datos = { torre: val('torre'), apto: val('apto'), relacion: val('relacion') || 'Propietario', nombre: val('nombre'), telefono: val('telefono') };
    if (!res && !datos.apto) { toast('Escribe tu apartamento o casa'); const a = $('of-a'); if (a) a.focus(); return; }
    if (b) { b.disabled = true; b.classList.add('cargando'); }
    try {
      const r = await q(sb.rpc('registrar_atencion', { p_token: S.sub.token, p_torre: datos.torre, p_apto: datos.apto, p_relacion: datos.relacion, p_motivo: d.v, p_nombre: datos.nombre || (res ? ((S.user.user_metadata || {}).nombre || '') : ''), p_telefono: datos.telefono, p_detalle: null }));
      if (!res) { const prev = lsGet('c360_visitante') || {}; lsSet('c360_visitante', { ...prev, ...Object.fromEntries(Object.entries(datos).filter(([, v]) => v)) }); }
      lsSet('c360_turno', { token: S.sub.token, id: r.id, fecha: HOY() });
      go('turno', { token: S.sub.token, id: r.id });
    } finally { if (b) { b.disabled = false; b.classList.remove('cargando'); } }
  },
  relOf: d => { borradorOf(); S.sub.rel = d.v; render(); },
  datosOf: () => { borradorOf(); S.sub.datos = 1; render(); },
  otraVisita: () => { lsSet('c360_turno', null); go('oficina', { token: S.sub.token }); },
  atenderOf: async d => {
    await q(sb.from('atenciones').update({ estado: 'En atención', atendido_por: S.user.id, atendido_nombre: (S.user.user_metadata || {}).nombre || S.user.email.split('@')[0] }).eq('id', d.id));
    render();
  },
  noVinoOf: async d => { await q(sb.from('atenciones').update({ estado: 'No se presentó', resultado: 'No se presentó' }).eq('id', d.id)); render(); },
  imprimirCartel: () => { document.body.classList.add('imprime-cartel'); window.print(); setTimeout(() => document.body.classList.remove('imprime-cartel'), 500); },
  copiarOf: async d => { try { await navigator.clipboard.writeText(d.v); toast('Enlace copiado'); } catch (e) { toast(d.v, 8000); } },
  nuevoTokenOf: async () => { await q(sb.from('conjuntos').update({ oficina_token: crypto.randomUUID().replace(/-/g, '') }).eq('id', C())); toast('Código nuevo generado. Imprime el cartel otra vez.', 5000); render(); }
});
Object.assign(CHG, {
  resultadoOf: el => { const box = el.form.querySelector('.of-seg-fecha'); if (box) box.hidden = el.value !== 'Requiere seguimiento'; }
});
Object.assign(FORM, {
  finalizarOf: async (f, form) => {
    const seg = f.resultado === 'Requiere seguimiento';
    await q(sb.from('atenciones').update({ estado: 'Atendido', resultado: f.resultado, nota: f.nota || null, seguimiento_fecha: seg ? f.seguimiento_fecha || addDays(HOY(), 3) : null }).eq('id', form.dataset.id));
    toast(seg ? 'Atención finalizada. Queda en seguimientos pendientes.' : 'Atención finalizada', 4000); render();
  },
  cerrarSegOf: async (f, form) => {
    await q(sb.from('atenciones').update({ seguimiento_cerrado_at: new Date().toISOString(), seguimiento_nota: f.nota }).eq('id', form.dataset.id));
    toast('Seguimiento cerrado. Se le avisó a la unidad.', 4000); render();
  },
  calificarOf: async f => {
    await q(sb.rpc('calificar_atencion', { p_id: S.sub.id, p_token: S.sub.token, p_cal: Number(f.cal), p_comentario: f.comentario || null }));
    toast('¡Gracias por tu calificación!'); render();
  }
});
