/* Ticket de venta en comandos ESC/POS para impresora termica.
   Los estilos son propios de Inventser (inspirados en la idea de
   formatos de ticket configurables, sin copiar marca ni textos).
   El mismo diseno se refleja en el componente Ticket.jsx para la
   vista previa y la impresion por dialogo del sistema. */

export const ESTILOS_TICKET = [
  { id: 'clasico', nombre: 'Clásico', descripcion: 'Centrado, separadores y total destacado.' },
  { id: 'moderno', nombre: 'Moderno', descripcion: 'Encabezado grande y totales alineados a la derecha.' },
  { id: 'minimalista', nombre: 'Minimalista', descripcion: 'Sin separadores, solo lo esencial.' },
  { id: 'compacto', nombre: 'Compacto', descripcion: 'Letra chica, una línea por partida, ahorra papel.' },
  { id: 'abarrotes', nombre: 'Abarrotes', descripcion: 'Total muy grande y partidas claras para mostrador.' },
];

export function dinero(n) {
  return '$' + (Number(n) || 0).toFixed(2);
}

export function fechaHora(iso) {
  const f = iso ? new Date(iso) : new Date();
  return f.toLocaleString('es-MX', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

const METODOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', otro: 'Otro' };
export function nombreMetodo(m) {
  return METODOS[m] || 'Efectivo';
}

/* Contenido del QR segun configuracion de la empresa. */
export function contenidoQr(datos, configEmpresa) {
  const modo = (configEmpresa && configEmpresa.qr_modo) || 'folio';
  if (modo === 'ninguno') return null;
  if (modo === 'url') return 'https://inventser.online';
  return 'Folio ' + (datos.numero || '') + ' Total ' + dinero(datos.total);
}

/* ---------- ESC/POS ---------- */

const ESC = 0x1b;
const GS = 0x1d;

function bytesTexto(texto) {
  // WPC1252 (ESC t 16): cubre acentos y enie en la mayoria de termicas.
  const salida = [];
  for (const ch of String(texto)) {
    const codigo = ch.codePointAt(0);
    if (codigo < 256) salida.push(codigo);
    else if (ch === '—' || ch === '–') salida.push(0x2d);
    else if (ch === '·') salida.push(0x2e);
    else salida.push(0x3f); // '?'
  }
  return salida;
}

class ConstructorEscPos {
  constructor(columnas) {
    this.columnas = columnas;
    this.bytes = [];
    this.cmd([ESC, 0x40]); // inicializar
    this.cmd([ESC, 0x74, 16]); // tabla de caracteres WPC1252
  }
  cmd(arr) { this.bytes.push(...arr); return this; }
  alinear(modo) { return this.cmd([ESC, 0x61, modo]); } // 0 izq, 1 centro, 2 der
  negrita(activa) { return this.cmd([ESC, 0x45, activa ? 1 : 0]); }
  tamano(ancho, alto) { return this.cmd([GS, 0x21, ((ancho - 1) << 4) | (alto - 1)]); }
  linea(texto = '') {
    this.bytes.push(...bytesTexto(texto), 0x0a);
    return this;
  }
  separador(caracter = '-') {
    return this.linea(caracter.repeat(this.columnas));
  }
  /* Texto a la izquierda y monto a la derecha en la misma linea. */
  par(izquierda, derecha) {
    const izq = String(izquierda);
    const der = String(derecha);
    const espacios = Math.max(1, this.columnas - izq.length - der.length);
    return this.linea(izq + ' '.repeat(espacios) + der);
  }
  qr(contenido) {
    const datos = bytesTexto(contenido);
    const longitud = datos.length + 3;
    const pL = longitud % 256;
    const pH = Math.floor(longitud / 256);
    this.alinear(1);
    this.cmd([GS, 0x28, 0x6b, 4, 0, 49, 65, 50, 0]); // modelo 2
    this.cmd([GS, 0x28, 0x6b, 3, 0, 49, 67, 6]); // tamano de modulo
    this.cmd([GS, 0x28, 0x6b, 3, 0, 49, 69, 49]); // correccion M
    this.cmd([GS, 0x28, 0x6b, pL, pH, 49, 80, 48, ...datos]); // guardar
    this.cmd([GS, 0x28, 0x6b, 3, 0, 49, 81, 48]); // imprimir
    this.alinear(0);
    return this;
  }
  corte() { return this.cmd([GS, 0x56, 66, 0]); } // corte parcial con avance
  cajon() { return this.cmd([ESC, 0x70, 0, 25, 250]); } // pulso al cajon
  fin() { return new Uint8Array(this.bytes); }
}

/**
 * Construye los bytes ESC/POS del ticket.
 * datos: respuesta de /api/scan/venta (numero, items, totales, empresa...)
 * configEmpresa: { estilo, leyenda, qr_modo }
 * configDispositivo: { anchoPapel, corteAutomatico, abrirCajon }
 */
export function construirTicketEscPos(datos, configEmpresa, configDispositivo) {
  const ancho = configDispositivo.anchoPapel === 58 ? 58 : 80;
  const columnas = ancho === 58 ? 32 : 48;
  const estilo = (configEmpresa && configEmpresa.estilo) || 'clasico';
  const empresa = datos.empresa || {};
  const t = new ConstructorEscPos(columnas);

  // Encabezado
  t.alinear(1);
  if (estilo === 'moderno' || estilo === 'abarrotes') t.tamano(2, 2);
  else if (estilo !== 'compacto' && estilo !== 'minimalista') t.tamano(1, 2);
  t.negrita(true).linea(empresa.nombre || 'Inventser').negrita(false).tamano(1, 1);
  if (empresa.rif) t.linea('RFC: ' + empresa.rif);
  if (estilo === 'clasico') t.separador('=');
  if (estilo === 'abarrotes') t.separador('*');
  t.alinear(0);
  t.par('Folio: ' + (datos.numero || '-'), fechaHora(datos.fecha));
  if (datos.cajero) t.linea('Cajero: ' + datos.cajero);
  if (estilo !== 'minimalista') t.separador('-');

  // Partidas
  for (const item of datos.items || []) {
    const cantidad = Number(item.cantidad) || 0;
    const precio = Number(item.precio_unitario) || 0;
    if (estilo === 'compacto') {
      t.par(`${cantidad} x ${item.nombre}`, dinero(item.subtotal));
    } else {
      t.linea(item.nombre);
      t.par(`  ${cantidad} x ${dinero(precio)}`, dinero(item.subtotal));
    }
  }
  if (estilo !== 'minimalista') t.separador('-');

  // Totales
  t.par('Subtotal', dinero(datos.subtotal));
  if (Number(datos.descuento) > 0) t.par('Descuento', '-' + dinero(datos.descuento));
  if (Number(datos.impuesto) > 0) t.par('IVA', dinero(datos.impuesto));
  if (Number(datos.iva_incluido) > 0) t.par('IVA incluido', dinero(datos.iva_incluido));
  if (estilo === 'abarrotes' || estilo === 'moderno') {
    t.tamano(2, 2).negrita(true);
    // Con doble ancho caben la mitad de columnas.
    const mitad = Math.floor(columnas / 2);
    const izq = 'TOTAL';
    const der = dinero(datos.total);
    t.linea(izq + ' '.repeat(Math.max(1, mitad - izq.length - der.length)) + der);
    t.negrita(false).tamano(1, 1);
  } else {
    t.negrita(true).par('TOTAL', dinero(datos.total)).negrita(false);
  }
  t.par('Pago: ' + nombreMetodo(datos.metodo_pago), '');
  if (datos.metodo_pago === 'efectivo' && datos.pago_recibido != null) {
    t.par('Recibido', dinero(datos.pago_recibido));
    t.par('Cambio', dinero(datos.cambio));
  }

  // Pie
  if (estilo === 'clasico') t.separador('=');
  const qr = contenidoQr(datos, configEmpresa);
  if (qr) t.linea('').qr(qr);
  t.alinear(1);
  const leyenda = (configEmpresa && configEmpresa.leyenda) || 'Gracias por su compra';
  if (leyenda) t.linea(leyenda);
  t.linea('inventser.online');
  t.alinear(0);
  t.linea('').linea('').linea('');

  if (configDispositivo.abrirCajon) t.cajon();
  if (configDispositivo.corteAutomatico) t.corte();
  return t.fin();
}

/* Ticket de prueba para verificar impresora y papel. */
export function construirPruebaEscPos(configDispositivo) {
  const ancho = configDispositivo.anchoPapel === 58 ? 58 : 80;
  const columnas = ancho === 58 ? 32 : 48;
  const t = new ConstructorEscPos(columnas);
  t.alinear(1).tamano(1, 2).negrita(true).linea('Inventser').negrita(false).tamano(1, 1);
  t.linea('Prueba de impresora');
  t.linea('Papel ' + ancho + ' mm - ' + columnas + ' columnas');
  t.separador('-');
  t.alinear(0).par('Izquierda', 'Derecha');
  t.linea('Acentos: á é í ó ú ñ');
  t.qr('https://inventser.online');
  t.alinear(1).linea('Si lees esto, la impresora').linea('quedo configurada.');
  t.alinear(0).linea('').linea('').linea('');
  if (configDispositivo.abrirCajon) t.cajon();
  if (configDispositivo.corteAutomatico) t.corte();
  return t.fin();
}
