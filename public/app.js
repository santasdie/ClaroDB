// =========================================================================
// ClaroBD Web - lógica de la interfaz
// =========================================================================
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

const estado = {
  modo: null,
  catalogos: null,
  rol: 'cliente',
  idCliente: null,
  idTecnico: null
};

// ------------------------------------------------------------- utilidades
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const soles = (n) =>
  'S/ ' + Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Las fechas se muestran tal como están guardadas en la BD (hora del servidor SQL)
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

// Envía un formulario deshabilitando el botón mientras tanto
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
  try {
    const e = await api('GET', '/api/estado');
    estado.modo = e.modo;
    $('#aviso-demo').hidden = e.modo !== 'demo';
    if (e.modo === 'demo') {
      c.className = 'conexion demo';
      $('.txt', c).textContent = 'Modo demo · datos en memoria';
    } else if (e.conectado) {
      c.className = 'conexion ok';
      $('.txt', c).textContent = `SQL Server · ${e.baseDatos} @ ${e.servidor}`;
    } else {
      c.className = 'conexion mal';
      $('.txt', c).textContent = 'Sin conexión a SQL Server';
    }
    const aviso = $('#aviso-error');
    aviso.hidden = !(e.modo === 'sql' && !e.conectado);
    if (!aviso.hidden) {
      aviso.innerHTML = `<strong>No se pudo conectar a SQL Server</strong> (${esc(e.servidor)} / ${esc(e.baseDatos)}).<br>${esc(e.error || '')}`;
    }
    return e.modo === 'demo' || e.conectado;
  } catch (_) {
    c.className = 'conexion mal';
    $('.txt', c).textContent = 'Servidor web no disponible';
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
  // selector de cliente
  const selCli = $('#cli-selector');
  llenarSelect(selCli, opciones('clientes'));
  if (!estado.idCliente || !c.clientes.some((x) => x.IdCliente === estado.idCliente)) {
    estado.idCliente = c.clientes.length ? c.clientes[0].IdCliente : null;
  }
  if (estado.idCliente) selCli.value = String(estado.idCliente);

  // selector de técnico
  const selTec = $('#sop-selector');
  llenarSelect(selTec, c.tecnicos.map((t) => [t.IdTecnico, `tec_${t.IdTecnico} · ${t.Nombre} (${t.ZonaAsignada})`]));
  if (!estado.idTecnico || !c.tecnicos.some((t) => t.IdTecnico === estado.idTecnico)) {
    estado.idTecnico = c.tecnicos.length ? c.tecnicos[c.tecnicos.length > 1 ? 1 : 0].IdTecnico : null;
  }
  if (estado.idTecnico) selTec.value = String(estado.idTecnico);
}

// Solo muestra promociones del plan elegido en el mismo formulario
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
    return;
  }
  const d = await api('GET', `/api/clientes/${estado.idCliente}`);
  const cl = d.cliente;
  $('#cli-ficha').innerHTML = `<span>DNI <b>${esc(cl.Dni)}</b></span><span>Celular <b>${esc(cl.NumeroCelular)}</b></span>
    <span>Correo <b>${esc(cl.Correo || '-')}</b></span><span>Cliente desde <b>${fecha(cl.FechaRegistro, false)}</b></span>`;

  $('#cli-facturas').innerHTML = filas(d.facturas, 6, (f) => `<tr>
    <td>${esc(f.NumeroFactura)}<span class="sub">${fecha(f.FechaEmision, false)}</span></td>
    <td>${esc(f.Origen)}</td>
    <td class="num">${soles(f.MontoTotal)}</td>
    <td class="num">${soles(f.Saldo)}</td>
    <td>${badge(f.EstadoPago)}</td>
    <td>${f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA'
      ? `<button class="btn btn-primario btn-sm" data-pagar="${f.IdFactura}" data-numero="${esc(f.NumeroFactura)}" data-saldo="${f.Saldo}">Pagar</button>`
      : ''}</td></tr>`, 'Sin facturas');

  $('#cli-contratos').innerHTML = filas(d.contratos, 6, (k) => `<tr>
    <td>${k.IdContrato}</td><td>${esc(k.NombrePlan)}</td><td>${esc(k.NombrePromocion || '-')}</td>
    <td>${fecha(k.FechaInicio, false)}</td><td class="num">${soles(k.PrecioMensual)}</td><td>${badge(k.Estado)}</td></tr>`, 'Sin contratos');

  $('#cli-compras').innerHTML = filas(d.compras, 7, (v) => `<tr>
    <td>${v.IdVenta}</td><td>${fecha(v.FechaVenta)}</td><td>${esc(v.Equipo)}</td><td>${esc(v.PlanContratado)}</td>
    <td>${esc(v.Asesor)}<span class="sub">${esc(v.Tienda)}</span></td><td class="num">${soles(v.TotalVenta)}</td><td>${badge(v.Estado)}</td></tr>`, 'Sin compras');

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
    $('#sop-info').innerHTML = `<span>Usuario BD <b>${esc(d.usuarioBD)}</b></span>
      <span>RLS: ves <b>${d.reclamos.length}</b> de <b>${d.totalEnTabla}</b> reclamos de la tabla</span>`;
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
    kpi('Equipos en catálogo', k.Equipos, `${k.UnidadesStock} unidades en stock`),
    kpi('Facturas', `${k.FacturasPagadas} pagadas`, `${k.FacturasPendientes} pendientes`),
    kpi('Reclamos abiertos', k.ReclamosAbiertos, 'ABIERTO + EN_ATENCION'),
    kpi('Cambios auditados', k.CambiosAuditados, 'AUDITORIA_RECLAMOS')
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

  $('#sup-info').textContent = `${d.info.BaseDatos} · RECOVERY ${d.info.ModeloRecuperacion} · ${d.info.Edicion || ''}`;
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
function registrarEventos() {
  $$('.rol').forEach((b) => b.addEventListener('click', () => cambiarRol(b.dataset.rol)));
  $$('[data-ir-rol]').forEach((b) => b.addEventListener('click', () => cambiarRol(b.dataset.irRol)));

  $('#cli-selector').addEventListener('change', (e) => {
    estado.idCliente = Number(e.target.value);
    refrescar({ catalogos: false });
  });
  $('#sop-selector').addEventListener('change', (e) => {
    estado.idTecnico = Number(e.target.value);
    refrescar({ catalogos: false });
  });

  // filtros de promociones y total estimado
  $$('form').forEach((f) => {
    const plan = f.querySelector('[name=idPlan]');
    if (plan) plan.addEventListener('change', () => filtrarPromos(f));
  });
  $('#form-venta').addEventListener('change', () => actualizarTotalForm($('#form-venta'), '#venta-total'));

  // ---- cliente
  alEnviar($('#form-reclamo'), async (d, form) => {
    const r = await api('POST', '/api/reclamos', { ...d, idCliente: estado.idCliente });
    form.reset();
    toast(`Reclamo #${r.IdReclamo} registrado y asignado a ${r.Tecnico || 'nadie'} (tec_${r.IdTecnico}).`);
    await refrescar();
  });

  $('#cli-facturas').addEventListener('click', (e) => {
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
    toast(`Pago aplicado. Saldo restante ${soles(r.SaldoRestante)} · factura ${r.EstadoFactura}.`);
    await refrescar();
  });

  // modal de pedido rápido del cliente
  $('#btn-abrir-pedido').addEventListener('click', async () => {
    try {
      const sig = await api('GET', '/api/ventas/siguiente-factura');
      const f = $('#form-pedido');
      f.numeroFactura.value = sig.numeroFactura;
      actualizarTotalForm(f, '#pedido-total');
      $('#dlg-pedido').showModal();
    } catch (e) {
      mostrarError(e);
    }
  });
  $('#pedido-cancelar').addEventListener('click', () => $('#dlg-pedido').close());
  $('#form-pedido').addEventListener('change', () => actualizarTotalForm($('#form-pedido'), '#pedido-total'));
  alEnviar($('#form-pedido'), async (d) => {
    const r = await api('POST', '/api/ventas', { ...d, idCliente: estado.idCliente });
    $('#dlg-pedido').close();
    toast(`Pedido #${r.IdVenta} registrado · factura #${r.IdFactura} por ${soles(r.Total)}.`);
    await refrescar();
  });

  // ---- ventas
  alEnviar($('#form-cliente'), async (d, form) => {
    const r = await api('POST', '/api/clientes', d);
    form.reset();
    estado.idCliente = r.IdCliente;
    toast(`${r.Mensaje} ID ${r.IdCliente} (ejecutado como ${r.EjecutadoComo}).`);
    await refrescar();
  });
  alEnviar($('#form-venta'), async (d) => {
    const r = await api('POST', '/api/ventas', d);
    toast(`Venta #${r.IdVenta} registrada · factura #${r.IdFactura} por ${soles(r.Total)} (como ${r.EjecutadoComo}).`);
    await refrescar();
  });
  alEnviar($('#form-contrato'), async (d) => {
    const r = await api('POST', '/api/contratos', d);
    toast(`Contrato #${r.IdContrato} activado · ${soles(r.PrecioMensual)} al mes (como ${r.EjecutadoComo}).`);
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
      toast(`Reclamo #${id} → ${r.EstadoActual} (como ${r.EjecutadoComo}). Cambio auditado.`);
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
            `<span class="ok">SELECT COUNT(*) FROM dbo.RECLAMOS  -- misma consulta, distinto usuario</span>\n\n` +
            r.filas.map((f) => `${esc(f.Usuario).padEnd(20)} ${esc(f.Rol).padEnd(16)} → ${f.Visibles} fila(s)`).join('\n');
        } else {
          const explicacion = {
            229: 'Permiso denegado: ese usuario/rol no tiene permiso para esta operación.',
            52004: 'El trigger trg_CLIENTES_BloquearBorrado impidió borrar un cliente con historial.'
          }[r.ErrorNum];
          out.innerHTML =
            `Usuario: ${esc(r.Usuario)}\n` +
            (r.Bloqueado
              ? `<span class="ok">✔ BLOQUEADO</span> · error ${esc(r.ErrorNum)}\n` +
                (explicacion ? `${esc(explicacion)}\nMensaje de SQL Server: ` : '') + esc(r.Mensaje)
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
      toast('Datos de ejemplo restaurados.');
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
  // revisa la conexión cada 30 s y recarga los datos si se recuperó
  setInterval(async () => {
    const antes = ok;
    ok = await cargarEstado();
    if (ok && !antes) await refrescar();
  }, 30000);
})();
