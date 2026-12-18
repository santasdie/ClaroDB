// =========================================================================
// ClaroBD Web - public/app.js completo
// =========================================================================
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

const CREDS_DEMO = {
  ventas: { usuario: 'usr_ventas_demo', clave: 'ClaroVentas#2026' },
  supervisor: { usuario: 'admin_clarobd', clave: 'ClaroAdmin#2026' }
};

const estado = {
  modo: null,
  catalogos: null,
  datosSupervisor: null,
  ventasCache: [],
  rolLoginTab: 'cliente',
  sesion: JSON.parse(localStorage.getItem('clarobd_sesion') || 'null'),
  idTecnico: null,
  backups: JSON.parse(localStorage.getItem('clarobd_backups') || '[]'),
  specsEquipos: JSON.parse(localStorage.getItem('clarobd_specs_equipos') || '{}')
};

// ------------------------------------------------------------- utilidades
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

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
  PAGADA: 'b-ok', COMPLETADA: 'b-ok', ACTIVO: 'b-ok', RESUELTO: 'b-ok', OK: 'b-ok',
  PENDIENTE: 'b-warn', ABIERTO: 'b-warn', SUSPENDIDO: 'b-warn',
  EN_ATENCION: 'b-info', CERRADO: 'b-gris',
  VENCIDA: 'b-mal', ANULADA: 'b-mal', ANULADO: 'b-mal', CANCELADO: 'b-mal'
};
const badge = (txt) => `<span class="badge ${CLASE_ESTADO[txt] || 'b-gris'}">${esc(String(txt).replace('_', ' '))}</span>`;
const badgeStock = (n) => {
  const qty = Number(n || 0);
  if (qty <= 0) return '<span class="badge b-mal">AGOTADO</span>';
  if (qty <= 3) return `<span class="badge b-warn">Stock bajo · ${qty}</span>`;
  return `<span class="badge b-ok">${qty} disp.</span>`;
};
const vacio = (cols, txt = 'Sin registros') => `<tr><td class="vacio" colspan="${cols}">${txt}</td></tr>`;
const filas = (lista, cols, fn, txtVacio) => (lista && lista.length ? lista.map(fn).join('') : vacio(cols, txtVacio));

function getSpecsEquipo(eq) {
  return (
    estado.specsEquipos[String(eq.IdEquipo)] ||
    estado.specsEquipos[`${eq.Marca} ${eq.Modelo}`.toLowerCase()] ||
    eq.Descripcion ||
    'Garantía Claro 12 meses · Equipo liberado'
  );
}
function guardarSpecsEquipo(id, marca, modelo, specs) {
  const txt = String(specs || '').trim();
  if (!txt) return;
  if (id != null) estado.specsEquipos[String(id)] = txt;
  estado.specsEquipos[`${marca} ${modelo}`.toLowerCase()] = txt;
  localStorage.setItem('clarobd_specs_equipos', JSON.stringify(estado.specsEquipos));
}

function setError(form, name, msg) {
  const input = form?.querySelector(`[name="${name}"]`);
  const err = form?.querySelector(`[data-err="${name}"]`);
  if (input) input.classList.toggle('invalido', Boolean(msg));
  if (err) err.textContent = msg || '';
}
function limpiarErrores(form) {
  if (!form) return;
  form.querySelectorAll('.field-error').forEach((e) => (e.textContent = ''));
  form.querySelectorAll('.invalido').forEach((i) => i.classList.remove('invalido'));
}
function soloDigitos(input, max) {
  input.addEventListener('input', () => {
    const limpio = input.value.replace(/\D/g, '').slice(0, max);
    if (input.value !== limpio) input.value = limpio;
  });
}

let temporizadorToast;
function toast(msg, { error = false, detalle = '' } = {}) {
  const t = $('#toast');
  if (!t) return;
  t.innerHTML = esc(msg) + (detalle ? `<small>${esc(detalle)}</small>` : '');
  t.className = 'visible' + (error ? ' error' : '');
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => (t.className = error ? 'error' : ''), error ? 6000 : 3400);
}

async function api(metodo, url, cuerpo) {
  const r = await fetch(url, {
    method: metodo,
    headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const texto = await r.text();
  let datos = {};
  try {
    datos = texto ? JSON.parse(texto) : {};
  } catch (_) {
    datos = {
      error: r.status === 502 ? 'Servidor caído o reiniciando (502).' : `Respuesta no JSON (${r.status})`
    };
  }
  if (!r.ok) {
    const e = new Error(datos.error || `Error ${r.status}`);
    e.detalle = datos.detalle || '';
    e.status = r.status;
    throw e;
  }
  return datos;
}
const mostrarError = (e) => toast(e.message, { error: true, detalle: e.detalle || '' });
const datosForm = (form) => Object.fromEntries(new FormData(form).entries());

function descargarCSV(nombre, filasCsv) {
  if (!filasCsv.length) return toast('No hay datos para exportar.', { error: true });
  const headers = Object.keys(filasCsv[0]);
  const escapar = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escapar).join(','), ...filasCsv.map((r) => headers.map((h) => escapar(r[h])).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombre}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast(`CSV "${nombre}.csv" descargado.`);
}

// ------------------------------------------------------------- vistas y sesión
function actualizarVistaSesion() {
  const logueado = Boolean(estado.sesion);
  const vistaLogin = $('#vista-login');
  const appShell = $('#app-shell');
  if (vistaLogin) {
    vistaLogin.hidden = logueado;
    vistaLogin.style.display = logueado ? 'none' : '';
  }
  if (appShell) {
    appShell.hidden = !logueado;
    appShell.style.display = logueado ? 'block' : 'none';
  }
  if (!logueado) return;

  const etiquetas = {
    cliente: 'Portal del cliente',
    ventas: 'Panel de trabajador',
    supervisor: 'Panel de supervisor'
  };
  if ($('#topbar-rol-label')) $('#topbar-rol-label').textContent = etiquetas[estado.sesion.rol] || 'Portal';
  if ($('#topbar-usuario')) $('#topbar-usuario').textContent = estado.sesion.usuario || estado.sesion.rol;
  $$('.panel').forEach((p) => p.classList.toggle('activo', p.id === `panel-${estado.sesion.rol}`));
}

function seleccionarTabLogin(rol) {
  estado.rolLoginTab = rol;
  $$('.login-tab').forEach((b) => b.classList.toggle('activo', b.dataset.loginRol === rol));
  if ($('#login-campos-cliente')) $('#login-campos-cliente').hidden = rol !== 'cliente';
  if ($('#login-campos-staff')) $('#login-campos-staff').hidden = rol === 'cliente';
  if ($('#btn-ir-registro')) $('#btn-ir-registro').hidden = rol !== 'cliente';
  limpiarErrores($('#form-login-unificado'));

  const demoTxt = $('#demo-cred-texto');
  if (!demoTxt) return;
  if (rol === 'cliente') {
    demoTxt.innerHTML = 'Demo: <strong>DNI cliente registrado</strong>';
  } else {
    const c = CREDS_DEMO[rol];
    demoTxt.innerHTML = `Demo: <strong>${c.usuario}</strong> / ${c.clave}`;
  }
}

function cerrarSesion() {
  estado.sesion = null;
  localStorage.removeItem('clarobd_sesion');
  const formLogin = $('#form-login-unificado');
  const formReg = $('#form-registro-unificado');
  if (formLogin) {
    formLogin.reset();
    formLogin.hidden = false;
  }
  if (formReg) formReg.hidden = true;
  seleccionarTabLogin('cliente');
  actualizarVistaSesion();
  toast('Sesión cerrada.');
}

// ------------------------------------------------------------- catálogos
async function cargarEstado() {
  const c = $('#conexion');
  try {
    const e = await api('GET', '/api/estado');
    estado.modo = e.modo;
    if ($('#btn-reiniciar-demo')) $('#btn-reiniciar-demo').hidden = e.modo !== 'demo';
    if (c) {
      c.className = e.modo === 'demo' ? 'conexion demo' : e.conectado ? 'conexion ok' : 'conexion mal';
      const txt = $('.txt', c);
      if (txt) {
        txt.textContent = e.modo === 'demo' ? 'Entorno en memoria' : e.conectado ? `SQL Server · ${e.baseDatos}` : 'Sin conexión';
      }
    }
  } catch (_) {}
}

async function cargarCatalogos() {
  estado.catalogos = await api('GET', '/api/catalogos');
  llenarListas();
}

function opciones(tipo) {
  const c = estado.catalogos;
  if (!c) return [];
  switch (tipo) {
    case 'clientes':
      return c.clientes.map((x) => [x.IdCliente, `${x.Nombres} (${x.Dni})`]);
    case 'empleados':
      return c.empleados.map((x) => [x.IdEmpleado, `${x.NombreCompleto} · ${x.NombreTienda}`]);
    case 'equipos-opcional':
      return [['', '— Sin equipo —'], ...c.equipos.map((x) => [x.IdEquipo, `${x.Marca} ${x.Modelo} · ${soles(x.Precio)} · stock ${x.Stock}`, x.Stock <= 0])];
    case 'planes-opcional':
      return [['', '— Sin plan —'], ...c.planes.map((x) => [x.IdPlan, `${x.NombrePlan} · ${soles(x.PrecioPlan)}`])];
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
  const selTec = $('#sop-selector');
  if (selTec && estado.catalogos?.tecnicos) {
    llenarSelect(selTec, estado.catalogos.tecnicos.map((t) => [t.IdTecnico, `${t.Nombre} · ${t.ZonaAsignada}`]));
    if (!estado.idTecnico && estado.catalogos.tecnicos.length) estado.idTecnico = estado.catalogos.tecnicos[0].IdTecnico;
    if (estado.idTecnico) selTec.value = String(estado.idTecnico);
  }
}

function actualizarTotalForm(form, outSel) {
  const c = estado.catalogos;
  const out = $(outSel);
  if (!c || !form || !out) return;
  const eq = c.equipos.find((x) => String(x.IdEquipo) === form.idEquipo?.value);
  const pl = c.planes.find((x) => String(x.IdPlan) === form.idPlan?.value);
  const pr = c.promociones.find((x) => String(x.IdPromocion) === form.idPromocion?.value && x.Vigente);
  const precioPlan = pl ? pl.PrecioPlan * (1 - (pr ? Number(pr.Descuento) : 0) / 100) : 0;
  out.textContent = soles((eq ? eq.Precio : 0) + Math.round(precioPlan * 100) / 100);
}

// ------------------------------------------------------------- render CLIENTE
function pintarTiendaCliente() {
  const cont = $('#cli-equipos-grid');
  if (!cont || !estado.catalogos) return;
  const q = ($('#tienda-buscar')?.value || '').trim().toLowerCase();
  const soloStock = Boolean($('#tienda-solo-stock')?.checked);
  const lista = estado.catalogos.equipos.filter((e) => {
    if (soloStock && Number(e.Stock) <= 0) return false;
    return !q || `${e.Marca} ${e.Modelo} ${getSpecsEquipo(e)}`.toLowerCase().includes(q);
  });
  cont.innerHTML = lista.length
    ? lista.map((e) => {
        const agotado = Number(e.Stock) <= 0;
        return `<article class="producto-card">
          <div class="producto-top"><span class="producto-marca">${esc(e.Marca)}</span>${badgeStock(e.Stock)}</div>
          <h3>${esc(e.Modelo)}</h3>
          <p class="producto-specs">${esc(getSpecsEquipo(e))}</p>
          <div class="producto-foot">
            <span class="producto-precio">${soles(e.Precio)}</span>
            <button class="btn btn-primario btn-sm" type="button" data-comprar-equipo="${e.IdEquipo}" ${agotado ? 'disabled' : ''}>${agotado ? 'Agotado' : 'Comprar ahora'}</button>
          </div>
        </article>`;
      }).join('')
    : '<p class="nota">No hay equipos que coincidan con tu filtro.</p>';
}

async function cargarCliente() {
  if (!estado.sesion || estado.sesion.rol !== 'cliente') return;
  const c = estado.catalogos;
  pintarTiendaCliente();
  if ($('#cli-planes') && c) {
    $('#cli-planes').innerHTML = filas(c.planes, 4, (p) => {
      const promo = c.promociones.find((x) => x.IdPlan === p.IdPlan && x.Vigente);
      return `<tr><td>${esc(p.NombrePlan)}</td><td class="num">${p.DatosGB ? p.DatosGB + ' GB' : 'Fibra'}</td><td class="num">${soles(p.PrecioPlan)}</td><td>${promo ? `${esc(promo.NombrePromocion)}<span class="sub">${soles(promo.PrecioConPromo)} / mes</span>` : '—'}</td></tr>`;
    });
  }

  const d = await api('GET', `/api/clientes/${estado.sesion.idCliente}`);
  const cl = d.cliente;
  if ($('#cli-ficha')) {
    $('#cli-ficha').innerHTML = `<span><b>${esc(cl.Nombres)}</b></span><span>DNI <b>${esc(cl.Dni)}</b></span><span>Celular <b>${esc(cl.NumeroCelular)}</b></span><span>Correo <b>${esc(cl.Correo || '-')}</b></span>`;
  }

  const saldoTotal = d.facturas.filter((f) => f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA').reduce((a, f) => a + Number(f.Saldo || 0), 0);
  const kpi = (t, v, s = '') => `<div class="kpi"><span>${t}</span><strong>${v}</strong>${s ? `<small>${s}</small>` : ''}</div>`;
  if ($('#cli-kpis')) {
    $('#cli-kpis').innerHTML = [
      kpi('Saldo pendiente', soles(saldoTotal)),
      kpi('Planes activos', d.contratos.filter((k) => k.Estado === 'ACTIVO').length),
      kpi('Pedidos y compras', d.compras.length),
      kpi('Reclamos en curso', d.reclamos.filter((r) => r.Estado === 'ABIERTO' || r.Estado === 'EN_ATENCION').length)
    ].join('');
  }

  if ($('#cli-facturas')) {
    $('#cli-facturas').innerHTML = filas(d.facturas, 6, (f) => `<tr><td>${esc(f.NumeroFactura)}<span class="sub">${fecha(f.FechaEmision, false)}</span></td><td>${esc(f.Origen)}</td><td class="num">${soles(f.MontoTotal)}</td><td class="num">${soles(f.Saldo)}</td><td>${badge(f.EstadoPago)}</td><td>${f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA' ? `<button class="btn btn-primario btn-sm" data-pagar="${f.IdFactura}" data-numero="${esc(f.NumeroFactura)}" data-saldo="${f.Saldo}">Pagar</button>` : ''}</td></tr>`);
  }
  if ($('#cli-facturas-resumen')) {
    $('#cli-facturas-resumen').innerHTML = filas(d.facturas.slice(0, 4), 4, (f) => `<tr><td>${esc(f.NumeroFactura)}</td><td class="num">${soles(f.Saldo)}</td><td>${badge(f.EstadoPago)}</td><td>${f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA' ? `<button class="btn btn-primario btn-sm" data-pagar="${f.IdFactura}" data-numero="${esc(f.NumeroFactura)}" data-saldo="${f.Saldo}">Pagar</button>` : ''}</td></tr>`);
  }
  if ($('#cli-contratos')) {
    $('#cli-contratos').innerHTML = filas(d.contratos, 6, (k) => `<tr><td>${k.IdContrato}</td><td>${esc(k.NombrePlan)}</td><td>${esc(k.NombrePromocion || '-')}</td><td>${fecha(k.FechaInicio, false)}</td><td class="num">${soles(k.PrecioMensual)}</td><td>${badge(k.Estado)}</td></tr>`);
  }
  if ($('#cli-contratos-resumen')) {
    $('#cli-contratos-resumen').innerHTML = filas(d.contratos.slice(0, 4), 3, (k) => `<tr><td>${esc(k.NombrePlan)}</td><td class="num">${soles(k.PrecioMensual)}</td><td>${badge(k.Estado)}</td></tr>`);
  }
  if ($('#cli-compras')) {
    $('#cli-compras').innerHTML = filas(d.compras, 7, (v) => `<tr><td>${v.IdVenta}</td><td>${fecha(v.FechaVenta)}</td><td>${esc(v.Equipo)}</td><td>${esc(v.PlanContratado)}</td><td>${esc(v.Asesor)}<span class="sub">${esc(v.Tienda)}</span></td><td class="num">${soles(v.TotalVenta)}</td><td>${badge(v.Estado)}</td></tr>`);
  }
  if ($('#cli-reclamos')) {
    $('#cli-reclamos').innerHTML = filas(d.reclamos, 5, (r) => `<tr><td>${r.IdReclamo}</td><td>${fecha(r.FechaReclamo)}</td><td>${esc(r.Motivo)}<span class="sub">${esc(r.Descripcion)}</span></td><td>${esc(r.Tecnico || 'Sin asignar')}</td><td>${badge(r.Estado)}</td></tr>`);
  }
}

// ------------------------------------------------------------- render TRABAJADOR
async function cargarTrabajador() {
  const c = estado.catalogos;
  if (!c) return;
  const totalUnidades = c.equipos.reduce((a, e) => a + Number(e.Stock || 0), 0);
  const bajoStock = c.equipos.filter((e) => Number(e.Stock) <= 3).length;
  if ($('#ven-kpis')) {
    $('#ven-kpis').innerHTML = `
      <div class="kpi"><span>Equipos registrados</span><strong>${c.equipos.length}</strong></div>
      <div class="kpi"><span>Unidades en stock</span><strong>${totalUnidades}</strong></div>
      <div class="kpi"><span>Stock bajo / agotado</span><strong>${bajoStock}</strong></div>
    `;
  }
  if ($('#ven-equipos')) {
    $('#ven-equipos').innerHTML = filas(c.equipos, 5, (e) => `<tr>
      <td>${e.IdEquipo}</td>
      <td><strong>${esc(e.Marca)} ${esc(e.Modelo)}</strong><span class="sub">${esc(getSpecsEquipo(e))}</span></td>
      <td class="num">${soles(e.Precio)}</td>
      <td class="num">${badgeStock(e.Stock)}</td>
      <td><div class="celda-acciones"><input type="number" min="1" step="1" value="5" data-cant-ven-de="${e.IdEquipo}" />
        <button class="btn btn-borde btn-sm" data-reponer-ven="${e.IdEquipo}">+ Stock</button></div></td></tr>`);
  }

  const [ventas, sig] = await Promise.all([api('GET', '/api/ventas'), api('GET', '/api/ventas/siguiente-factura')]);
  estado.ventasCache = ventas;
  const numFac = $('#form-venta [name=numeroFactura]');
  if (numFac) numFac.value = sig.numeroFactura;
  if ($('#ven-ventas')) {
    $('#ven-ventas').innerHTML = filas(ventas, 8, (v) => `<tr><td>${v.IdVenta}</td><td>${fecha(v.FechaVenta)}</td><td>${esc(v.Cliente)}</td><td>${esc(v.Equipo)}</td><td>${esc(v.PlanNombre)}</td><td>${esc(v.Asesor)}</td><td>${esc(v.NumeroFactura || '-')}${v.EstadoPago ? '<br>' + badge(v.EstadoPago) : ''}</td><td class="num">${soles(v.TotalVenta)}</td></tr>`);
  }
  actualizarTotalForm($('#form-venta'), '#venta-total');

  if (estado.idTecnico) {
    try {
      const d = await api('GET', `/api/soporte/${estado.idTecnico}/reclamos`);
      if ($('#sop-info')) $('#sop-info').innerHTML = `<span>Asignados: <b>${d.reclamos.length}</b> de <b>${d.totalEnTabla}</b></span>`;
      if ($('#sop-reclamos')) {
        $('#sop-reclamos').innerHTML = filas(d.reclamos, 7, (r) => `<tr><td>${r.IdReclamo}</td><td>${fecha(r.FechaReclamo)}</td><td>${esc(r.Cliente)}</td><td>${esc(r.Motivo)}</td><td class="desc">${esc(r.Descripcion)}</td><td>${badge(r.Estado)}</td>
          <td><div class="celda-acciones"><select data-estado-de="${r.IdReclamo}">${['ABIERTO', 'EN_ATENCION', 'RESUELTO', 'CERRADO'].map((s) => `<option${s === r.Estado ? ' selected' : ''}>${s}</option>`).join('')}</select>
          <button class="btn btn-borde btn-sm" data-guardar-reclamo="${r.IdReclamo}">Guardar</button></div></td></tr>`);
      }
    } catch (_) {}
  }
}

// ------------------------------------------------------------- render SUPERVISOR
async function cargarSupervisor() {
  const d = await api('GET', '/api/supervisor');
  estado.datosSupervisor = d;
  const k = d.kpis;
  const kpi = (t, v, s = '') => `<div class="kpi"><span>${t}</span><strong>${v}</strong>${s ? `<small>${s}</small>` : ''}</div>`;
  if ($('#sup-kpis')) {
    $('#sup-kpis').innerHTML = [
      kpi('Total vendido', soles(k.TotalVendido), `Cobrado: ${soles(k.TotalCobrado)}`),
      kpi('Clientes', k.Clientes, `${k.ContratosActivos} contratos activos`),
      kpi('Equipos', k.Equipos, `${k.UnidadesStock} en stock`),
      kpi('Facturas pendientes', k.FacturasPendientes)
    ].join('');
  }
  if ($('#sup-pendientes')) {
    $('#sup-pendientes').innerHTML = filas(d.facturasPendientes, 6, (f) => `<tr><td>${esc(f.NumeroFactura)}</td><td>${fecha(f.FechaEmision, false)}</td><td>${esc(f.Dni)}</td><td>${esc(f.Nombres)}</td><td class="num">${soles(f.MontoTotal)}</td><td class="num">${soles(f.Saldo)}</td></tr>`);
  }
  if ($('#sup-auditoria')) {
    $('#sup-auditoria').innerHTML = filas(d.auditoria, 6, (a) => `<tr><td>${a.IdAuditoria}</td><td>#${a.IdReclamo}</td><td>${badge(a.EstadoNuevo || '-')}</td><td>tec_${esc(a.IdTecnicoNuevo ?? '-')}</td><td><code>${esc(a.UsuarioSQL)}</code></td><td>${fecha(a.FechaCambio)}</td></tr>`);
  }
  if ($('#sup-backups')) {
    $('#sup-backups').innerHTML = filas(estado.backups, 5, (b) => `<tr><td><b>${esc(b.tipo)}</b></td><td><code>${esc(b.archivo)}</code></td><td class="num">${Number(b.tamanoMB || 0).toFixed(1)}</td><td>${badge(b.estado || 'OK')}</td><td>${fecha(b.fecha)}</td></tr>`);
  }
}

async function refrescar() {
  if (!estado.sesion) return;
  try {
    if (!estado.catalogos) await cargarCatalogos();
    if (estado.sesion.rol === 'cliente') await cargarCliente();
    if (estado.sesion.rol === 'ventas') await cargarTrabajador();
    if (estado.sesion.rol === 'supervisor') await cargarSupervisor();
  } catch (e) {
    mostrarError(e);
  }
}

// ------------------------------------------------------------- eventos y validaciones
function registrarEventos() {
  $$('input[name="dni"]').forEach((i) => soloDigitos(i, 8));
  $$('input[name="numeroCelular"]').forEach((i) => soloDigitos(i, 9));

  $$('.login-tab').forEach((b) => b.addEventListener('click', () => seleccionarTabLogin(b.dataset.loginRol)));
  $('#btn-ir-registro')?.addEventListener('click', () => {
    $('#form-login-unificado').hidden = true;
    $('#form-registro-unificado').hidden = false;
  });
  $('#btn-volver-login')?.addEventListener('click', () => {
    $('#form-registro-unificado').hidden = true;
    $('#form-login-unificado').hidden = false;
  });
  $('#btn-demo-rellenar')?.addEventListener('click', () => {
    const f = $('#form-login-unificado');
    if (!f) return;
    if (estado.rolLoginTab === 'cliente') {
      const primero = estado.catalogos?.clientes?.[0];
      if (primero) f.dni.value = primero.Dni;
      else toast('No hay clientes cargados aún.', { error: true });
    } else {
      const c = CREDS_DEMO[estado.rolLoginTab];
      f.usuario.value = c.usuario;
      f.clave.value = c.clave;
    }
  });

  $('#form-login-unificado')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    const btn = f.querySelector('[type="submit"]');
    limpiarErrores(f);

    if (!estado.catalogos) {
      try {
        await cargarCatalogos();
      } catch (err) {
        toast('No se pudo cargar el catálogo desde el servidor.', { error: true, detalle: err.message });
      }
    }

    if (estado.rolLoginTab === 'cliente') {
      const dni = (f.dni?.value || '').trim();
      if (!/^\d{8}$/.test(dni)) {
        setError(f, 'dni', 'El DNI debe tener exactamente 8 números (sin letras).');
        return;
      }
      const clientes = estado.catalogos?.clientes || [];
      const encontrado = clientes.find((c) => String(c.Dni).trim() === dni);
      if (!encontrado) {
        setError(f, 'dni', clientes.length ? 'No existe un cliente registrado con este DNI.' : 'No hay clientes cargados; revisa la conexión del servidor.');
        return;
      }
      estado.sesion = { rol: 'cliente', usuario: encontrado.Nombres, idCliente: Number(encontrado.IdCliente) };
    } else {
      const usuario = (f.usuario?.value || '').trim();
      const clave = (f.clave?.value || '').trim();
      if (!usuario) { setError(f, 'usuario', 'Ingresa tu usuario.'); return; }
      if (!clave) { setError(f, 'clave', 'Ingresa tu contraseña.'); return; }
      const esperado = CREDS_DEMO[estado.rolLoginTab];
      if (!esperado || usuario !== esperado.usuario || clave !== esperado.clave) {
        setError(f, 'clave', 'Credenciales incorrectas para este perfil.');
        return;
      }
      estado.sesion = { rol: estado.rolLoginTab, usuario };
    }

    localStorage.setItem('clarobd_sesion', JSON.stringify(estado.sesion));
    if (btn) btn.disabled = true;
    try {
      actualizarVistaSesion();
      await refrescar();
      toast(`Sesión iniciada como ${estado.sesion.usuario}.`);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#form-registro-unificado')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    limpiarErrores(f);
    const d = datosForm(f);
    let ok = true;
    if (!/^\d{8}$/.test(d.dni)) { setError(f, 'dni', 'El DNI debe tener exactamente 8 números.'); ok = false; }
    if (!/^9\d{8}$/.test(d.numeroCelular)) { setError(f, 'numeroCelular', 'El celular debe tener 9 números y empezar en 9.'); ok = false; }
    if (!d.nombres.trim() || /\d/.test(d.nombres)) { setError(f, 'nombres', 'Ingresa un nombre válido sin números.'); ok = false; }
    if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) { setError(f, 'correo', 'Correo electrónico inválido.'); ok = false; }
    if (!ok) return;
    try {
      const r = await api('POST', '/api/clientes', d);
      estado.sesion = { rol: 'cliente', usuario: d.nombres.trim(), idCliente: Number(r.IdCliente) };
      localStorage.setItem('clarobd_sesion', JSON.stringify(estado.sesion));
      f.reset();
      actualizarVistaSesion();
      toast('Cuenta creada correctamente.');
      await refrescar();
    } catch (e) { mostrarError(e); }
  });

  $('#btn-cerrar-sesion')?.addEventListener('click', cerrarSesion);

  $$('.subtab[data-sub]').forEach((b) => b.addEventListener('click', () => {
    $$('.subtab[data-sub]').forEach((x) => x.classList.toggle('activo', x === b));
    $$('[data-sub-panel]').forEach((p) => p.classList.toggle('activo', p.dataset.subPanel === b.dataset.sub));
  }));
  $$('[data-ir-sub]').forEach((b) => b.addEventListener('click', () => $(`.subtab[data-sub="${b.dataset.irSub}"]`)?.click()));

  $$('.subtab[data-sub-trab]').forEach((b) => b.addEventListener('click', () => {
    $$('.subtab[data-sub-trab]').forEach((x) => x.classList.toggle('activo', x === b));
    $$('[data-trab-panel]').forEach((p) => p.classList.toggle('activo', p.dataset.trabPanel === b.dataset.subTrab));
  }));

  $('#tienda-buscar')?.addEventListener('input', pintarTiendaCliente);
  $('#tienda-solo-stock')?.addEventListener('change', pintarTiendaCliente);
  $('#cli-equipos-grid')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-comprar-equipo]');
    if (!b) return;
    try {
      const sig = await api('GET', '/api/ventas/siguiente-factura');
      const f = $('#form-pedido');
      if (!f) return;
      f.numeroFactura.value = sig.numeroFactura;
      f.idEquipo.value = b.dataset.comprarEquipo;
      actualizarTotalForm(f, '#pedido-total');
      $('#dlg-pedido').showModal();
    } catch (err) { mostrarError(err); }
  });

  $('#btn-abrir-pedido')?.addEventListener('click', () => $('#dlg-pedido')?.showModal());
  $('#btn-abrir-pedido-2')?.addEventListener('click', () => $('#dlg-pedido')?.showModal());
  $('#pedido-cancelar')?.addEventListener('click', () => $('#dlg-pedido')?.close());
  $('#form-pedido')?.addEventListener('change', () => actualizarTotalForm($('#form-pedido'), '#pedido-total'));
  $('#form-pedido')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const d = datosForm(ev.currentTarget);
    try {
      const r = await api('POST', '/api/ventas', { ...d, idCliente: estado.sesion.idCliente });
      $('#dlg-pedido')?.close();
      toast(`Pedido #${r.IdVenta} registrado.`);
      await refrescar();
      $('#comp-fecha').textContent = new Date().toLocaleString('es-PE');
      $('#comp-detalle').innerHTML = `<div class="comp-fila"><span>Venta</span><strong>#${r.IdVenta}</strong></div><div class="comp-fila"><span>Factura</span><strong>${esc(r.NumeroFactura || d.numeroFactura)}</strong></div><div class="comp-fila comp-total"><span>Total</span><strong>${soles(r.Total)}</strong></div>`;
      $('#dlg-comprobante')?.showModal();
    } catch (e) { mostrarError(e); }
  });
  $('#comp-cerrar')?.addEventListener('click', () => $('#dlg-comprobante')?.close());
  $('#comp-imprimir')?.addEventListener('click', () => window.print());

  $('#form-reclamo')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    limpiarErrores(f);
    const d = datosForm(f);
    if (!d.descripcion.trim()) { setError(f, 'descripcion', 'Describe tu reclamo.'); return; }
    try {
      await api('POST', '/api/reclamos', { ...d, idCliente: estado.sesion.idCliente });
      f.reset();
      toast('Reclamo enviado.');
      await refrescar();
    } catch (e) { mostrarError(e); }
  });

  $('#panel-cliente')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pagar]');
    if (!b) return;
    const f = $('#form-pago');
    if (!f) return;
    f.idFactura.value = b.dataset.pagar;
    f.monto.value = Number(b.dataset.saldo).toFixed(2);
    $('#pago-numero').textContent = b.dataset.numero;
    $('#dlg-pago')?.showModal();
  });
  $('#pago-cancelar')?.addEventListener('click', () => $('#dlg-pago')?.close());
  $('#form-pago')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await api('POST', '/api/pagos', datosForm(ev.currentTarget));
      $('#dlg-pago')?.close();
      toast('Pago aplicado.');
      await refrescar();
    } catch (e) { mostrarError(e); }
  });

  $('#form-equipo-ventas')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    limpiarErrores(f);
    const d = datosForm(f);
    let ok = true;
    if (!d.marca.trim()) { setError(f, 'marca', 'Ingresa la marca.'); ok = false; }
    if (!d.modelo.trim()) { setError(f, 'modelo', 'Ingresa el modelo.'); ok = false; }
    if (!(Number(d.precio) > 0)) { setError(f, 'precio', 'El precio debe ser mayor a 0.'); ok = false; }
    if (d.stock === '' || Number(d.stock) < 0 || !Number.isInteger(Number(d.stock))) { setError(f, 'stock', 'Stock inválido (entero >= 0).'); ok = false; }
    if (!ok) return;
    try {
      const { specs, ...payload } = d;
      const r = await api('POST', '/api/equipos', { ...payload, descripcion: specs });
      guardarSpecsEquipo(r.IdEquipo, d.marca, d.modelo, specs);
      f.reset();
      toast(`Dispositivo #${r.IdEquipo} agregado.`);
      await refrescar();
    } catch (e) { mostrarError(e); }
  });

  $('#ven-equipos')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-reponer-ven]');
    if (!b) return;
    const id = b.dataset.reponerVen;
    const cantidad = $(`[data-cant-ven-de="${id}"]`)?.value;
    if (!(Number(cantidad) >= 1)) return toast('Ingresa una cantidad válida (>= 1).', { error: true });
    try {
      const r = await api('POST', `/api/equipos/${id}/stock`, { cantidad });
      toast(`Stock actualizado a ${r.Stock}.`);
      await refrescar();
    } catch (err) { mostrarError(err); }
  });

  $('#form-cliente')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    limpiarErrores(f);
    const d = datosForm(f);
    let ok = true;
    if (!/^\d{8}$/.test(d.dni)) { setError(f, 'dni', 'El DNI debe tener 8 números (sin letras).'); ok = false; }
    if (!/^9\d{8}$/.test(d.numeroCelular)) { setError(f, 'numeroCelular', 'El celular debe tener 9 números y empezar en 9.'); ok = false; }
    if (!d.nombres.trim() || /\d/.test(d.nombres)) { setError(f, 'nombres', 'Ingresa un nombre válido sin números.'); ok = false; }
    if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) { setError(f, 'correo', 'Correo inválido.'); ok = false; }
    if (!ok) return;
    try {
      const r = await api('POST', '/api/clientes', d);
      f.reset();
      toast(`Cliente registrado (ID ${r.IdCliente}).`);
      await refrescar();
    } catch (e) { mostrarError(e); }
  });

  $('#form-venta')?.addEventListener('change', () => actualizarTotalForm($('#form-venta'), '#venta-total'));
  $('#form-venta')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const r = await api('POST', '/api/ventas', datosForm(ev.currentTarget));
      toast(`Venta #${r.IdVenta} registrada.`);
      await refrescar();
    } catch (e) { mostrarError(e); }
  });

  $('#sop-selector')?.addEventListener('change', (e) => {
    estado.idTecnico = Number(e.target.value);
    refrescar();
  });
  $('#sop-reclamos')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-guardar-reclamo]');
    if (!b) return;
    const id = b.dataset.guardarReclamo;
    try {
      await api('POST', `/api/soporte/reclamos/${id}/estado`, {
        idTecnico: estado.idTecnico,
        estado: $(`[data-estado-de="${id}"]`)?.value
      });
      toast(`Reclamo #${id} actualizado.`);
      await refrescar();
    } catch (err) { mostrarError(err); }
  });

  $('#toggle-modo-tecnico')?.addEventListener('change', (e) => document.body.classList.toggle('ocultar-tecnico', !e.target.checked));
  $$('[data-export-csv]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.exportCsv;
    if (t === 'ventas') descargarCSV('clarobd_ventas', estado.ventasCache);
    if (t === 'pendientes') descargarCSV('clarobd_pendientes', estado.datosSupervisor?.facturasPendientes || []);
    if (t === 'auditoria') descargarCSV('clarobd_auditoria', estado.datosSupervisor?.auditoria || []);
  }));
  $$('[data-backup]').forEach((b) => b.addEventListener('click', () => {
    const tipo = b.dataset.backup;
    const reg = {
      tipo,
      archivo: `ClaroBD_${tipo}_${Date.now()}.bak`,
      tamanoMB: tipo === 'FULL' ? 18.4 : 3.2,
      estado: 'SIMULADO',
      fecha: new Date().toISOString()
    };
    estado.backups = [reg, ...estado.backups].slice(0, 10);
    localStorage.setItem('clarobd_backups', JSON.stringify(estado.backups));
    toast(`Respaldo ${tipo} registrado.`);
    cargarSupervisor();
  }));
  $('#btn-reiniciar-demo')?.addEventListener('click', async () => {
    try {
      await api('POST', '/api/demo/reiniciar');
      estado.backups = [];
      localStorage.removeItem('clarobd_backups');
      toast('Datos de prueba restaurados.');
      await refrescar();
    } catch (e) { mostrarError(e); }
  });
}

(async function iniciar() {
  registrarEventos();
  seleccionarTabLogin(estado.rolLoginTab);
  actualizarVistaSesion();
  await cargarEstado();
  try {
    await cargarCatalogos();
  } catch (e) {
    console.warn('Catálogo inicial no disponible:', e.message);
  }
  if (estado.sesion) await refrescar();
})();
