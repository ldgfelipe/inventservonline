'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchConSesion } from '@/lib/sesionCliente';
import { construirTicketEscPos, dinero } from '@/lib/escaner/ticketTexto';
import { imprimirBluetooth, imprimirSistema } from '@/lib/escaner/impresora';
import AltaRapida from './AltaRapida';
import Ticket from './Ticket';

/**
 * Modo Venta rapida: el carrito se llena escaneando, total en vivo,
 * cobro con metodo de pago y ticket imprimible. Los precios que se
 * ven salen del catalogo (lookup) y el servidor los vuelve a tomar
 * del catalogo al cobrar: el cliente nunca fija precios.
 */
export default function ModoVenta({
  registrarManejador, permisos, almacenId, configDispositivo, configTicket,
}) {
  const [carrito, setCarrito] = useState([]); // {producto_id, nombre, codigo, precio, cantidad, stock}
  const [metodo, setMetodo] = useState('efectivo');
  const [pagoRecibido, setPagoRecibido] = useState('');
  const [cobrando, setCobrando] = useState(false);
  const [ventaHecha, setVentaHecha] = useState(null);
  const [codigoNoEncontrado, setCodigoNoEncontrado] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const carritoRef = useRef(carrito);
  carritoRef.current = carrito;

  const puedeVender = permisos.includes('ventas.crear');
  const puedeCrear = permisos.includes('productos.crear');
  const total = carrito.reduce((suma, i) => suma + i.precio * i.cantidad, 0);

  function agregarAlCarrito(producto) {
    const actual = carritoRef.current;
    const existente = actual.find((i) => i.producto_id === producto.id);
    const cantidadNueva = existente ? existente.cantidad + 1 : 1;
    if (cantidadNueva > producto.stock_actual) {
      setError(`Sin stock suficiente de ${producto.nombre}: hay ${producto.stock_actual}.`);
      return;
    }
    setError('');
    if (existente) {
      setCarrito(actual.map((i) => (i.producto_id === producto.id
        ? { ...i, cantidad: cantidadNueva, stock: producto.stock_actual }
        : i)));
    } else {
      setCarrito([...actual, {
        producto_id: producto.id,
        nombre: producto.nombre,
        codigo: producto.codigo,
        precio: Number(producto.precio_venta) || 0,
        cantidad: 1,
        stock: producto.stock_actual,
      }]);
    }
  }

  async function alEscanear(codigo) {
    setAviso('');
    try {
      const r = await fetchConSesion('/api/scan/lookup?code=' + encodeURIComponent(codigo));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo buscar el producto');
      if (!j.encontrado) {
        setCodigoNoEncontrado(codigo);
        return;
      }
      setCodigoNoEncontrado('');
      agregarAlCarrito(j.producto);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    registrarManejador('venta', alEscanear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cambiarCantidad(productoId, cantidad) {
    setCarrito(carrito.map((i) => {
      if (i.producto_id !== productoId) return i;
      const nueva = Math.max(1, Math.min(cantidad, i.stock || cantidad));
      return { ...i, cantidad: nueva };
    }));
  }

  function quitar(productoId) {
    setCarrito(carrito.filter((i) => i.producto_id !== productoId));
  }

  async function imprimir(datos) {
    setError('');
    try {
      if (configDispositivo.salidaImpresora === 'bluetooth') {
        const bytes = construirTicketEscPos(datos, configTicket, configDispositivo);
        for (let copia = 0; copia < Math.max(1, configDispositivo.copias); copia += 1) {
          // eslint-disable-next-line no-await-in-loop
          await imprimirBluetooth(bytes);
        }
        setAviso('Ticket enviado a la impresora Bluetooth.');
      } else {
        imprimirSistema();
      }
    } catch (err) {
      setError('No se pudo imprimir: ' + err.message + ' Revisa la impresora en Configuracion.');
    }
  }

  async function cobrar() {
    setError('');
    setAviso('');
    setCobrando(true);
    try {
      const r = await fetchConSesion('/api/scan/venta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: carrito.map((i) => ({ producto_id: i.producto_id, cantidad: i.cantidad })),
          metodo_pago: metodo,
          pago_recibido: metodo === 'efectivo' && pagoRecibido !== '' ? Number(pagoRecibido) : null,
          almacen_id: almacenId || null,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo cobrar');
      setVentaHecha(j);
      setCarrito([]);
      setPagoRecibido('');
      if (j.aviso) setAviso(j.aviso);
      if (configDispositivo.imprimirAutomatico) {
        // Dar un respiro para que el ticket se renderice antes de imprimir.
        setTimeout(() => imprimir(j), 350);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCobrando(false);
    }
  }

  if (!puedeVender) {
    return (
      <p style={{ color: '#64748b', textAlign: 'center', padding: '24px 8px' }}>
        Tu rol no puede registrar ventas. Pide a un administrador que te de el permiso de ventas.
      </p>
    );
  }

  if (ventaHecha) {
    return (
      <div>
        <div style={{ padding: 16, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, marginBottom: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 15, color: '#166534' }}>Venta cobrada</div>
          <div style={{ fontSize: 30, fontWeight: 800 }}>{ventaHecha.numero}</div>
          <div style={{ fontSize: 18 }}>Total {dinero(ventaHecha.total)}</div>
          {ventaHecha.cambio != null && (
            <div style={{ fontSize: 18, fontWeight: 700 }}>Cambio {dinero(ventaHecha.cambio)}</div>
          )}
        </div>
        {aviso && (
          <div style={{ padding: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, marginBottom: 14, fontSize: 14 }}>
            {aviso}
          </div>
        )}
        {error && (
          <div style={{ padding: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, marginBottom: 14, color: '#b91c1c', fontSize: 14 }}>
            {error}
          </div>
        )}
        <div id="ticket-imprimible" style={{ border: '1px dashed #cbd5e1', borderRadius: 8, marginBottom: 14 }}>
          <Ticket
            datos={ventaHecha}
            configEmpresa={configTicket}
            anchoPapel={configDispositivo.anchoPapel}
            copias={configDispositivo.salidaImpresora === 'sistema' ? configDispositivo.copias : 1}
          />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-secundario" onClick={() => imprimir(ventaHecha)}
            style={{ flex: 1, padding: '16px', fontSize: 16, fontWeight: 700 }}>
            Imprimir ticket
          </button>
          <button type="button" className="btn" onClick={() => { setVentaHecha(null); setError(''); setAviso(''); }}
            style={{ flex: 1, padding: '16px', fontSize: 16, fontWeight: 700 }}>
            Nueva venta
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div style={{ padding: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, marginBottom: 14, color: '#b91c1c', fontSize: 15 }}>
          {error}
        </div>
      )}
      {codigoNoEncontrado && (
        puedeCrear ? (
          <div style={{ marginBottom: 14 }}>
            <AltaRapida
              codigo={codigoNoEncontrado}
              almacenId={almacenId}
              onCreado={(p) => { setCodigoNoEncontrado(''); agregarAlCarrito(p); }}
              onCancelar={() => setCodigoNoEncontrado('')}
            />
          </div>
        ) : (
          <div style={{ padding: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, marginBottom: 14, fontSize: 15 }}>
            Codigo <strong>{codigoNoEncontrado}</strong> no registrado y tu rol no puede crear productos.
          </div>
        )
      )}

      {carrito.length === 0 ? (
        <p style={{ color: '#64748b', textAlign: 'center', padding: '24px 8px' }}>
          Escanea productos para llenar la venta. Cada escaneo suma una pieza.
        </p>
      ) : (
        <>
          <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
            {carrito.map((item) => (
              <div key={item.producto_id} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: 12,
                background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12,
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{item.nombre}</div>
                  <div style={{ fontSize: 13, color: '#64748b' }}>
                    {dinero(item.precio)} c/u · stock {item.stock}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button type="button" className="btn btn-secundario" style={{ width: 40, height: 40, fontSize: 18 }}
                    onClick={() => cambiarCantidad(item.producto_id, item.cantidad - 1)}>−</button>
                  <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 800, fontSize: 17 }}>{item.cantidad}</span>
                  <button type="button" className="btn btn-secundario" style={{ width: 40, height: 40, fontSize: 18 }}
                    onClick={() => cambiarCantidad(item.producto_id, item.cantidad + 1)}>+</button>
                </div>
                <div style={{ minWidth: 76, textAlign: 'right', fontWeight: 800 }}>
                  {dinero(item.precio * item.cantidad)}
                </div>
                <button type="button" aria-label="Quitar" onClick={() => quitar(item.producto_id)}
                  style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: 20, cursor: 'pointer', padding: 4 }}>
                  ×
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, fontWeight: 800, marginBottom: 14 }}>
            <span>Total</span>
            <span>{dinero(total)}</span>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            {[['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia']].map(([id, etiqueta]) => (
              <button key={id} type="button" onClick={() => setMetodo(id)}
                style={{
                  flex: 1, padding: '14px 4px', fontSize: 15, fontWeight: 700, borderRadius: 12,
                  border: metodo === id ? '2px solid #2563eb' : '1px solid #cbd5e1',
                  background: metodo === id ? '#2563eb' : '#fff',
                  color: metodo === id ? '#fff' : '#334155', cursor: 'pointer',
                }}>
                {etiqueta}
              </button>
            ))}
          </div>

          {metodo === 'efectivo' && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
              <input
                type="number" inputMode="decimal" min="0" step="0.01" value={pagoRecibido}
                onChange={(e) => setPagoRecibido(e.target.value)}
                placeholder="Pago recibido"
                style={{
                  flex: 1, padding: '14px', border: '1px solid #cbd5e1', borderRadius: 12,
                  fontSize: 17, boxSizing: 'border-box',
                }}
              />
              {pagoRecibido !== '' && Number(pagoRecibido) >= total && (
                <div style={{ fontWeight: 800, fontSize: 16, whiteSpace: 'nowrap' }}>
                  Cambio {dinero(Number(pagoRecibido) - total)}
                </div>
              )}
            </div>
          )}

          <button type="button" className="btn" onClick={cobrar} disabled={cobrando}
            style={{ width: '100%', padding: '18px', fontSize: 18, fontWeight: 800 }}>
            {cobrando ? 'Cobrando…' : `Cobrar ${dinero(total)}`}
          </button>
        </>
      )}
    </div>
  );
}
