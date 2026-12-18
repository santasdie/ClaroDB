
// =========================================================================
// ClaroBD Web - lógica de la interfaz minimalista
// =========================================================================
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

const estado = {
  modo: null,
  catalogos: null,
  rol: 'cliente',
  subtab: 'resumen',
  idCliente: null,
  idTecnico: null
};

// ------------------------------------------------------------- utilidades
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const soles = (n) =>
  'S/ ' + Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fecha = (v, conHora = true) => {
  if (!v) return '-';
  const d = new Date(v);
  if (isNaN(d)) return esc(v);
  return d.toLocaleString('es-PE', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {})
  });
};

const CLASE_ESTADO = {
  PAGADA: 'b-ok', COMPLETADA: 'b-ok', ACTIVO: 'b-ok', RESUELTO: 'b-ok',
  PENDIENTE: 'b-warn', ABIERTO: 'b-warn', SUSPENDIDO: 'b-warn',
  EN_ATENCION: 'b-info',
  CERRADO: 'b-gris',
  VENCIDA: 'b-mal', ANULADA: 'b-mal', ANULADO: 'b-mal', CANCELADO: 'b-mal'
};
const badge = (txt) => `<span class="badge ${CLASE_ESTADO[txt] || 'b-gris'}">${esc(String(txt).replace('_', ' '))}</span>`;
const vacio = (cols, txt = 'Sin registros') => `<tr><td class="vacio" colspan="${cols}">${txt}</td></tr>`;
const filas = (lista, cols, fn, txtVacio) => (lista && lista.length ? lista.map(fn).join('') : vacio(cols, txtVacio));

let temporizadorToast;
function toast(msg, { error = false, detalle = '' } = {}) {
  const t = $('#toast');
  t.innerHTML = esc(msg) + (detalle ? `<small>${esc(detalle)}</small>` : '');
  t.className = 'visible' + (error ? ' error' : '');
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => (t.className = error ? 'error' : ''), error ? 6000 : 3200);
}

async function api(metodo, url, cuerpo) {
  const r = await fetch(url, {
    method: metodo,
    headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(datos.error || `Error ${r.status}`);
    e.detalle = datos.detalle;
    e.codigo = datos.codigo;
    throw e;
  }
  return datos;
}

const mostrarError = (e) =>
  toast(e.message, { error: true, detalle: [e.codigo ? `Código ${e.codigo}` : '', e.detalle || ''].filter(Boolean).join(' · ') });

const datosForm = (form) => Object.fromEntries(new FormData(form).entries());

function alEnviar(form, fn) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = form.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    try {
      await fn(datosForm(form), form);
    } catch (e) {
      mostrarError(e);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// ------------------------------------------------------------- conexión
async function cargarEstado() {
  const c = $('#conexion');
  const btnReset = $('#btn-reiniciar-demo');
  try {
    const e = await api('GET', '/api/estado');
    estado.modo = e.modo;
    if (btnReset) btnReset.hidden = e.modo !== 'demo';
    if (c) {
      if (e.modo === 'demo') {
        c.className = 'conexion demo';
        $('.txt', c).textContent = 'Entorno local en memoria (sin SQL Server en Railway)';
      } else if (e.conectado) {
        c.className = 'conexion ok';
        $('.txt', c).textContent = `Conectado a SQL Server · ${e.baseDatos}`;
      } else {
        c.className = 'conexion mal';
        $('.txt', c).textContent = 'Sin conexión a SQL Server';
      }
    }
    const aviso = $('#aviso-error');
    aviso.hidden = !(e.modo === 'sql' && !e.conectado);
    if (!aviso.hidden) {
      aviso.innerHTML = `<strong>No se pudo conectar a SQL Server</strong> (${esc(e.servidor)} / ${esc(e.baseDatos)}).<br>${esc(e.error || '')}`;
    }
    return e.modo === 'demo' || e.conectado;
  } catch (_) {
    if (c) {
      c.className = 'conexion mal';
      $('.txt', c).textContent = 'Servidor web no disponible';
    }
    return false;
  }
}

// ------------------------------------------------------------- catálogos y listas
async function cargarCatalogos() {
  estado.catalogos = await api('GET', '/api/catalogos');
  llenarListas();
}

function opciones(tipo) {
  const c = estado.catalogos;
  switch (tipo) {
    case 'clientes':
      return c.clientes.map((x) => [x.IdCliente, `${x.Nombres} (${x.Dni})`]);
    case 'empleados':
      return c.empleados.map((x) => [x.IdEmpleado, `${x.NombreCompleto} · ${x.NombreTienda}`]);
    case 'equipos-opcional':
      return [['', '— Sin equipo —'], ...c.equipos.map((x) => [x.IdEquipo, `${x.Marca} ${x.Modelo} · ${soles(x.Precio)} · stock ${x.Stock}`, x.Stock <= 0])];
    case 'planes-opcional':
      return [['', '— Sin plan —'], ...c.planes.map((x) => [x.IdPlan, `${x.NombrePlan} · ${soles(x.PrecioPlan)}`])];
    case 'planes':
      return c.planes.map((x) => [x.IdPlan, `${x.NombrePlan} · ${soles(x.PrecioPlan)}`]);
    case 'metodos':
      return c.metodosPago.map((x) => [x.IdMetodoPago, x.Banco ? `${x.TipoPago} · ${x.Banco}` : x.TipoPago]);
    case 'promos':
      return [['', '— Sin promoción —'], ...c.promociones.filter((p) => p.Vigente).map((p) => [p.IdPromocion, `${p.NombrePromocion} (-${Number(p.Descuento)}%)`, false, p.IdPlan])];
  }
  return [];
}

function llenarSelect(sel, lista) {
  const actual = sel.value;
  sel.innerHTML = lista
    .map(([v, txt, deshab, idPlan]) => `<option value="${esc(v)}"${deshab ? ' disabled' : ''}${idPlan != null ? ` data-plan="${esc(idPlan)}"` : ''}>${esc(txt)}</option>`)
    .join('');
  if (actual && [...sel.options].some((o) => o.value === actual && !o.disabled)) sel.value = actual;
}

function llenarListas() {
  $$('select[data-lista]').forEach((sel) => llenarSelect(sel, opciones(sel.dataset.lista)));
  $$('form').forEach(filtrarPromos);

  const c = estado.catalogos;
  const selCli = $('#cli-selector');
  llenarSelect(selCli, opciones('clientes'));
  if (!estado.idCliente || !c.clientes.some((x) => x.IdCliente === estado.idCliente)) {
    estado.idCliente = c.clientes.length ? c.clientes[0].IdCliente : null;
  }
  if (estado.idCliente) selCli.value = String(estado.idCliente);

  const selTec = $('#sop-selector');
  llenarSelect(selTec, c.tecnicos.map((t) => [t.IdTecnico, `${t.Nombre} · ${t.ZonaAsignada}`]));
  if (!estado.idTecnico || !c.tecnicos.some((t) => t.IdTecnico === estado.idTecnico)) {
    estado.idTecnico = c.tecnicos.length ? c.tecnicos[c.tecnicos.length > 1 ? 1 : 0].IdTecnico : null;
  }
  if (estado.idTecnico) selTec.value = String(estado.idTecnico);
}

function filtrarPromos(form) {
  const plan = form.querySelector('[name=idPlan]');
  const promo = form.querySelector('[name=idPromocion]');
  if (!plan || !promo) return;
  [...promo.options].forEach((o) => {
    if (!o.value) return;
    o.hidden = o.disabled = !plan.value || (o.dataset.plan && o.dataset.plan !== plan.value);
  });
  if (promo.selectedOptions[0] && promo.selectedOptions[0].disabled) promo.value = '';
}

function actualizarTotalForm(form, outSel) {
  filtrarPromos(form);
  const c = estado.catalogos;
  if (!c) return;
  const eq = c.equipos.find((x) => String(x.IdEquipo) === form.idEquipo.value);
  const pl = c.planes.find((x) => String(x.IdPlan) === form.idPlan.value);
  const pr = c.promociones.find((x) => String(x.IdPromocion) === form.idPromocion.value && x.Vigente);
  const precioPlan = pl ? pl.PrecioPlan * (1 - (pr ? Number(pr.Descuento) : 0) / 100) : 0;
  $(outSel).textContent = soles((eq ? eq.Precio : 0) + Math.round(precioPlan * 100) / 100);
}

function cambiarSubtab(sub) {
  estado.subtab = sub;
  $$('.subtab').forEach((b) => b.classList.toggle('activo', b.dataset.sub === sub));
  $$('[data-sub-panel]').forEach((p) => p.classList.toggle('activo', p.dataset.subPanel === sub));
}

// ------------------------------------------------------------- panel CLIENTE
async function cargarCliente() {
  const c = estado.catalogos;
  $('#cli-equipos').innerHTML = filas(c.equipos, 3, (e) =>
    `<tr><td>${esc(e.Marca)} ${esc(e.Modelo)}</td><td class="num">${soles(e.Precio)}</td><td class="num">${e.Stock > 0 ? e.Stock : badge('AGOTADO')}</td></tr>`);
  $('#cli-planes').innerHTML = filas(c.planes, 4, (p) => {
    const promo = c.promociones.find((x) => x.IdPlan === p.IdPlan && x.Vigente);
    return `<tr><td>${esc(p.NombrePlan)}</td><td class="num">${p.DatosGB ? p.DatosGB + ' GB' : 'Fibra'}</td>
      <td class="num">${soles(p.PrecioPlan)}</td>
      <td>${promo ? `${esc(promo.NombrePromocion)}<span class="sub">${soles(promo.PrecioConPromo)} / mes</span>` : '<span class="sub">—</span>'}</td></tr>`;
  });

  if (!estado.idCliente) {
    $('#cli-ficha').innerHTML = '';
    $('#cli-kpis').innerHTML = '';
    return;
  }
  const d = await api('GET', `/api/clientes/${estado.idCliente}`);
  const cl = d.cliente;
  $('#cli-ficha').innerHTML = `<span>DNI <b>${esc(cl.Dni)}</b></span><span>Celular <b>${esc(cl.NumeroCelular)}</b></span>
    <span>Correo <b>${esc(cl.Correo || '-')}</b></span>`;

  const saldoTotal = d.facturas
    .filter((f) => f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA')
    .reduce((acc, f) => acc + Number(f.Saldo || 0), 0);
  const planesActivos = d.contratos.filter((k) => k.Estado === 'ACTIVO').length;
  const reclamosAbiertos = d.reclamos.filter((r) => r.Estado === 'ABIERTO' || r.Estado === 'EN_ATENCION').length;

  const kpi = (t, v, s = '') => `<div class="kpi"><span>${t}</span><strong>${v}</strong>${s ? `<small>${s}</small>` : ''}</div>`;
  $('#cli-kpis').innerHTML = [
    kpi('Saldo pendiente', soles(saldoTotal), saldoTotal > 0 ? 'Tienes pagos por realizar' : 'Al día en tus pagos'),
    kpi('Planes activos', planesActivos, `${d.contratos.length} registrados en total`),
    kpi('Pedidos y compras', d.compras.length, 'Historial en Claro'),
    kpi('Reclamos en curso', reclamosAbiertos, `${d.reclamos.length} totales`)
  ].join('');

  const filaFactura = (f) => `<tr>
    <td>${esc(f.NumeroFactura)}<span class="sub">${fecha(f.FechaEmision, false)}</span></td>
    <td>${esc(f.Origen)}</td>
    <td class="num">${soles(f.MontoTotal)}</td>
    <td class="num">${soles(f.Saldo)}</td>
    <td>${badge(f.EstadoPago)}</td>
    <td>${f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA'
      ? `<button class="btn btn-primario btn-sm" data-pagar="${f.IdFactura}" data-numero="${esc(f.NumeroFactura)}" data-saldo="${f.Saldo}">Pagar</button>`
      : ''}</td></tr>`;

  $('#cli-facturas').innerHTML = filas(d.facturas, 6, filaFactura, 'Sin facturas');
  $('#cli-facturas-resumen').innerHTML = filas(d.facturas.slice(0, 4), 4, (f) => `<tr>
    <td>${esc(f.NumeroFactura)}<span class="sub">${fecha(f.FechaEmision, false)}</span></td>
    <td class="num">${soles(f.Saldo)}</td>
    <td>${badge(f.EstadoPago)}</td>
    <td>${f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA'
      ? `<button class="btn btn-primario btn-sm" data-pagar="${f.IdFactura}" data-numero="${esc(f.NumeroFactura)}" data-saldo="${f.Saldo}">Pagar</button>`
      : ''}</td></tr>`, 'Sin facturas recientes');

  $('#cli-contratos').innerHTML = filas(d.contratos, 6, (k) => `<tr>
    <td>${k.IdContrato}</td><td>${esc(k.NombrePlan)}</td><td>${esc(k.NombrePromocion || '-')}</td>
    <td>${fecha(k.FechaInicio, false)}</td><td class="num">${soles(k.PrecioMensual)}</td><td>${badge(k.Estado)}</td></tr>`, 'Sin contratos');

  $('#cli-contratos-resumen').innerHTML = filas(d.contratos.slice(0, 4), 3, (k) => `<tr>
    <td>${esc(k.NombrePlan)}<span class="sub">${esc(k.NombrePromocion || 'Tarifa regular')}</span></td>
    <td class="num">${soles(k.PrecioMensual)}</td><td>${badge(k.Estado)}</td></tr>`, 'Sin planes activos');

  $('#cli-compras').innerHTML = filas(d.compras, 7, (v) => `<tr>
    <td>${v.IdVenta}</td><td>${fecha(v.FechaVenta)}</td><td>${esc(v.Equipo)}</td><td>${esc(v.PlanContratado)}</td>
    <td>${esc(v.Asesor)}<span class="sub">${esc(v.Tienda)}</span></td><td class="num">${soles(v.TotalVenta)}</td><td>${badge(v.Estado)}</td></tr>`, 'Sin compras ni pedidos');

  $('#cli-reclamos').innerHTML = filas(d.reclamos, 5, (r) => `<tr>
    <td>${r.IdReclamo}</td><td>${fecha(r.FechaReclamo)}</td>
    <td>${esc(r.Motivo)}<span class="sub">${esc(r.Descripcion)}</span></td>
    <td>${esc(r.Tecnico || 'Sin asignar')}</td><td>${badge(r.Estado)}</td></tr>`, 'Sin reclamos');
}

// ------------------------------------------------------------- panel VENTAS
async function cargarVentas() {
  const c = estado.catalogos;
  $('#ven-equipos').innerHTML = filas(c.equipos, 4, (e) =>
    `<tr><td>${e.IdEquipo}</td><td>${esc(e.Marca)} ${esc(e.Modelo)}</td><td class="num">${soles(e.Precio)}</td><td class="num">${e.Stock > 0 ? e.Stock : badge('AGOTADO')}</td></tr>`);
  const [ventas, sig] = await Promise.all([api('GET', '/api/ventas'), api('GET', '/api/ventas/siguiente-factura')]);
  $('#form-venta [name=numeroFactura]').value = sig.numeroFactura;
  $('#ven-ventas').innerHTML = filas(ventas, 8, (v) => `<tr>
    <td>${v.IdVenta}</td><td>${fecha(v.FechaVenta)}</td><td>${esc(v.Cliente)}</td><td>${esc(v.Equipo)}</td><td>${esc(v.PlanNombre)}</td>
    <td>${esc(v.Asesor)}</td><td>${esc(v.NumeroFactura || '-')}${v.EstadoPago ? '<br>' + badge(v.EstadoPago) : ''}</td>
    <td class="num">${soles(v.TotalVenta)}</td></tr>`);
  actualizarTotalForm($('#form-venta'), '#venta-total');
}

// ------------------------------------------------------------- panel SOPORTE
async function cargarSoporte() {
  const tbody = $('#sop-reclamos');
  if (!estado.idTecnico) {
    tbody.innerHTML = vacio(7, 'No hay técnicos registrados');
    return;
  }
  try {
    const d = await api('GET', `/api/soporte/${estado.idTecnico}/reclamos`);
    $('#sop-info').innerHTML = `<span>Asignados: <b>${d.reclamos.length}</b> de <b>${d.totalEnTabla}</b> reclamos</span>`;
    tbody.innerHTML = filas(d.reclamos, 7, (r) => `<tr>
      <td>${r.IdReclamo}</td><td>${fecha(r.FechaReclamo)}</td><td>${esc(r.Cliente)}</td><td>${esc(r.Motivo)}</td>
      <td class="desc">${esc(r.Descripcion)}</td><td>${badge(r.Estado)}</td>
      <td><div class="celda-acciones">
        <select data-estado-de="${r.IdReclamo}">
          ${['ABIERTO', 'EN_ATENCION', 'RESUELTO', 'CERRADO'].map((s) => `<option${s === r.Estado ? ' selected' : ''}>${s}</option>`).join('')}
        </select>
        <button class="btn btn-borde btn-sm" data-guardar-reclamo="${r.IdReclamo}">Guardar</button>
      </div></td></tr>`, 'Este técnico no tiene reclamos asignados');
  } catch (e) {
    $('#sop-info').innerHTML = '';
    tbody.innerHTML = vacio(7, esc(e.message));
  }
}

// ------------------------------------------------------------- panel SUPERVISOR
async function cargarSupervisor() {
  const c = estado.catalogos;
  const d = await api('GET', '/api/supervisor');
  const k = d.kpis;
  const kpi = (titulo, valor, sub = '') => `<div class="kpi"><span>${titulo}</span><strong>${valor}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
  $('#sup-kpis').innerHTML = [
    kpi('Total vendido', soles(k.TotalVendido), `Cobrado: ${soles(k.TotalCobrado)}`),
    kpi('Clientes', k.Clientes, `${k.ContratosActivos} contratos activos`),
    kpi('Equipos', k.Equipos, `${k.UnidadesStock} en stock`),
    kpi('Facturas', `${k.FacturasPagadas} pagadas`, `${k.FacturasPendientes} pendientes`),
    kpi('Reclamos abiertos', k.ReclamosAbiertos, 'En atención'),
    kpi('Auditoría', k.CambiosAuditados, 'Cambios registrados')
  ].join('');

  $('#sup-equipos').innerHTML = filas(c.equipos, 5, (e) => `<tr>
    <td>${e.IdEquipo}</td><td>${esc(e.Marca)} ${esc(e.Modelo)}</td><td class="num">${soles(e.Precio)}</td>
    <td class="num">${e.Stock > 0 ? e.Stock : badge('AGOTADO')}</td>
    <td><div class="celda-acciones"><input type="number" min="1" step="1" value="5" aria-label="Cantidad" data-cant-de="${e.IdEquipo}" />
      <button class="btn btn-borde btn-sm" data-reponer="${e.IdEquipo}">+ Stock</button></div></td></tr>`);
  $('#sup-planes').innerHTML = filas(c.planes, 4, (p) =>
    `<tr><td>${p.IdPlan}</td><td>${esc(p.NombrePlan)}</td><td class="num">${p.DatosGB ? p.DatosGB + ' GB' : 'Fibra'}</td><td class="num">${soles(p.PrecioPlan)}</td></tr>`);

  $('#sup-pendientes').innerHTML = filas(d.facturasPendientes, 6, (f) => `<tr>
    <td>${esc(f.NumeroFactura)}</td><td>${fecha(f.FechaEmision, false)}</td><td>${esc(f.Dni)}</td><td>${esc(f.Nombres)}</td>
    <td class="num">${soles(f.MontoTotal)}</td><td class="num">${soles(f.Saldo)}</td></tr>`, 'No hay facturas pendientes');

  const tec = (id) => (id == null ? '-' : `tec_${id}`);
  $('#sup-auditoria').innerHTML = filas(d.auditoria, 6, (a) => `<tr>
    <td>${a.IdAuditoria}</td><td>#${a.IdReclamo}</td>
    <td>${a.EstadoAnterior === a.EstadoNuevo ? badge(a.EstadoNuevo) : `${badge(a.EstadoAnterior || '-')} → ${badge(a.EstadoNuevo || '-')}`}</td>
    <td>${a.IdTecnicoAnterior === a.IdTecnicoNuevo ? tec(a.IdTecnicoNuevo) : `${tec(a.IdTecnicoAnterior)} → ${tec(a.IdTecnicoNuevo)}`}</td>
    <td><code>${esc(a.UsuarioSQL)}</code></td><td>${fecha(a.FechaCambio)}</td></tr>`, 'Aún no hay cambios auditados');

  $('#sup-info').textContent = `${d.info.BaseDatos} · RECOVERY ${d.info.ModeloRecuperacion}`;
  $('#sup-archivos').innerHTML = filas(d.archivos, 4, (a) => `<tr>
    <td><b>${esc(a.Filegroup)}</b></td><td>${esc(a.Archivo)}<span class="sub">${esc(a.Ruta)}</span></td>
    <td class="num">${Number(a.TamanoMB).toFixed(1)}</td><td>${badge(a.Estado === 'ONLINE' ? 'ACTIVO' : a.Estado)}</td></tr>`);
  $('#sup-tablas').innerHTML = filas(d.tablas, 3, (t) =>
    `<tr><td>${esc(t.Tabla)}</td><td>${esc(t.Filegroup)}</td><td class="num">${t.Filas}</td></tr>`);
}

// ------------------------------------------------------------- navegación
const CARGADORES = { cliente: cargarCliente, ventas: cargarVentas, soporte: cargarSoporte, supervisor: cargarSupervisor };

async function refrescar({ catalogos = true } = {}) {
  try {
    if (catalogos) await cargarCatalogos();
    await CARGADORES[estado.rol]();
  } catch (e) {
    mostrarError(e);
  }
}

function cambiarRol(rol, { historial = true } = {}) {
  if (!CARGADORES[rol]) rol = 'cliente';
  estado.rol = rol;
  $$('.rol').forEach((b) => b.classList.toggle('activo', b.dataset.rol === rol));
  $$('.panel').forEach((p) => p.classList.toggle('activo', p.id === `panel-${rol}`));
  if (historial) history.replaceState(null, '', `#${rol}`);
  if (estado.catalogos) refrescar({ catalogos: false });
}

// ------------------------------------------------------------- eventos
async function abrirModalPedido() {
  try {
    const sig = await api('GET', '/api/ventas/siguiente-factura');
    const f = $('#form-pedido');
    f.numeroFactura.value = sig.numeroFactura;
    actualizarTotalForm(f, '#pedido-total');
    $('#dlg-pedido').showModal();
  } catch (e) {
    mostrarError(e);
  }
}

function registrarEventos() {
  $$('.rol').forEach((b) => b.addEventListener('click', () => cambiarRol(b.dataset.rol)));
  $$('[data-ir-rol]').forEach((b) => b.addEventListener('click', () => cambiarRol(b.dataset.irRol)));
  $$('.subtab').forEach((b) => b.addEventListener('click', () => cambiarSubtab(b.dataset.sub)));
  $$('[data-ir-sub]').forEach((b) => b.addEventListener('click', () => cambiarSubtab(b.dataset.irSub)));

  $('#cli-selector').addEventListener('change', (e) => {
    estado.idCliente = Number(e.target.value);
    refrescar({ catalogos: false });
  });
  $('#sop-selector').addEventListener('change', (e) => {
    estado.idTecnico = Number(e.target.value);
    refrescar({ catalogos: false });
  });

  $$('form').forEach((f) => {
    const plan = f.querySelector('[name=idPlan]');
    if (plan) plan.addEventListener('change', () => filtrarPromos(f));
  });
  $('#form-venta').addEventListener('change', () => actualizarTotalForm($('#form-venta'), '#venta-total'));

  // ---- cliente: pagar factura (delegado en todo el panel para Resumen y Facturas)
  $('#panel-cliente').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pagar]');
    if (!b) return;
    const f = $('#form-pago');
    f.idFactura.value = b.dataset.pagar;
    f.monto.value = Number(b.dataset.saldo).toFixed(2);
    f.monto.max = Number(b.dataset.saldo).toFixed(2);
    $('#pago-numero').textContent = b.dataset.numero;
    $('#dlg-pago').showModal();
  });
  $('#pago-cancelar').addEventListener('click', () => $('#dlg-pago').close());
  alEnviar($('#form-pago'), async (d) => {
    const r = await api('POST', '/api/pagos', d);
    $('#dlg-pago').close();
    toast(`Pago aplicado. Saldo restante ${soles(r.SaldoRestante)} · ${r.EstadoFactura}.`);
    await refrescar();
  });

  // ---- cliente: pedido rápido
  $('#btn-abrir-pedido').addEventListener('click', abrirModalPedido);
  $('#btn-abrir-pedido-2').addEventListener('click', abrirModalPedido);
  $('#pedido-cancelar').addEventListener('click', () => $('#dlg-pedido').close());
  $('#form-pedido').addEventListener('change', () => actualizarTotalForm($('#form-pedido'), '#pedido-total'));
  alEnviar($('#form-pedido'), async (d) => {
    const r = await api('POST', '/api/ventas', { ...d, idCliente: estado.idCliente });
    $('#dlg-pedido').close();
    toast(`Pedido #${r.IdVenta} registrado por ${soles(r.Total)}.`);
    await refrescar();
  });

  // ---- cliente: reclamo
  alEnviar($('#form-reclamo'), async (d, form) => {
    const r = await api('POST', '/api/reclamos', { ...d, idCliente: estado.idCliente });
    form.reset();
    toast(`Reclamo #${r.IdReclamo} registrado y asignado a ${r.Tecnico || 'soporte'}.`);
    await refrescar();
  });

  // ---- ventas
  alEnviar($('#form-cliente'), async (d, form) => {
    const r = await api('POST', '/api/clientes', d);
    form.reset();
    estado.idCliente = r.IdCliente;
    toast(`${r.Mensaje} (ID ${r.IdCliente}).`);
    await refrescar();
  });
  alEnviar($('#form-venta'), async (d) => {
    const r = await api('POST', '/api/ventas', d);
    toast(`Venta #${r.IdVenta} registrada · factura #${r.IdFactura} por ${soles(r.Total)}.`);
    await refrescar();
  });
  alEnviar($('#form-contrato'), async (d) => {
    const r = await api('POST', '/api/contratos', d);
    toast(`Contrato #${r.IdContrato} activado · ${soles(r.PrecioMensual)} / mes.`);
    await refrescar();
  });

  // ---- soporte
  $('#sop-reclamos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-guardar-reclamo]');
    if (!b) return;
    const id = b.dataset.guardarReclamo;
    const nuevo = $(`[data-estado-de="${id}"]`).value;
    b.disabled = true;
    try {
      const r = await api('POST', `/api/soporte/reclamos/${id}/estado`, { idTecnico: estado.idTecnico, estado: nuevo });
      toast(`Reclamo #${id} actualizado a ${r.EstadoActual}.`);
      await refrescar({ catalogos: false });
    } catch (err) {
      mostrarError(err);
      b.disabled = false;
    }
  });

  // ---- supervisor
  alEnviar($('#form-equipo'), async (d, form) => {
    const r = await api('POST', '/api/equipos', d);
    form.reset();
    toast(`Equipo #${r.IdEquipo} agregado al catálogo.`);
    await refrescar();
  });
  alEnviar($('#form-plan'), async (d, form) => {
    const r = await api('POST', '/api/planes', d);
    form.reset();
    toast(`Plan #${r.IdPlan} agregado.`);
    await refrescar();
  });
  $('#sup-equipos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-reponer]');
    if (!b) return;
    const id = b.dataset.reponer;
    const cantidad = $(`[data-cant-de="${id}"]`).value;
    b.disabled = true;
    try {
      const r = await api('POST', `/api/equipos/${id}/stock`, { cantidad });
      toast(`Stock del equipo #${id} ahora es ${r.Stock}.`);
      await refrescar();
    } catch (err) {
      mostrarError(err);
      b.disabled = false;
    }
  });

  $$('[data-prueba]').forEach((b) =>
    b.addEventListener('click', async () => {
      const tipo = b.dataset.prueba;
      const out = $('#prueba-resultado');
      b.disabled = true;
      try {
        const r = await api('POST', `/api/pruebas/${tipo}`, { idCliente: $('#prueba-cliente').value });
        out.hidden = false;
        if (tipo === 'rls') {
          out.innerHTML =
            `<span class="ok">SELECT COUNT(*) FROM dbo.RECLAMOS</span>\n\n` +
            r.filas.map((f) => `${esc(f.Usuario).padEnd(20)} ${esc(f.Rol).padEnd(16)} → ${f.Visibles} fila(s)`).join('\n');
        } else {
          out.innerHTML =
            `Usuario: ${esc(r.Usuario)}\n` +
            (r.Bloqueado
              ? `<span class="ok">✔ BLOQUEADO</span> · error ${esc(r.ErrorNum)}\n${esc(r.Mensaje)}`
              : `<span class="mal">✘ No se bloqueó</span>\n${esc(r.Mensaje)}`);
        }
      } catch (err) {
        mostrarError(err);
      } finally {
        b.disabled = false;
      }
    })
  );

  $('#btn-reiniciar-demo').addEventListener('click', async () => {
    try {
      await api('POST', '/api/demo/reiniciar');
      toast('Datos de prueba restaurados.');
      await refrescar();
    } catch (e) {
      mostrarError(e);
    }
  });

  window.addEventListener('hashchange', () => cambiarRol(location.hash.slice(1), { historial: false }));
}

// ------------------------------------------------------------- inicio
(async function iniciar() {
  registrarEventos();
  const rolInicial = location.hash.slice(1);
  if (CARGADORES[rolInicial]) cambiarRol(rolInicial, { historial: false });
  let ok = await cargarEstado();
  if (ok) await refrescar();
  setInterval(async () => {
    const antes = ok;
    ok = await cargarEstado();
    if (ok && !antes) await refrescar();
  }, 30000);
})();
