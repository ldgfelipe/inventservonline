'use client';

import { useEffect, useState } from 'react';
import { fetchConSesion } from '@/lib/sesionCliente';
import AltaRapida from './AltaRapida';

/**
 * Modo Inventario: escanear -> ver producto y stock -> Entrada,
 * Salida o Ajuste/Conteo con botones grandes. Si el codigo no
 * existe, alta rapida sin salir de la pantalla.
 */
export default function ModoInventario({ registrarManejador, permisos, almacenId }) {
  const [buscando, setBuscando] = useState(false);
  const [resultado, setResultado] = useState(null); // respuesta lookup
  const [codigoBuscado, setCodigoBuscado] = useState('');
  const [accion, setAccion] = useState('entrada');
  const [cantidad, setCantidad] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');

  const puedeEntrada = permisos.includes('movimientos.entrada');
  const puedeSalida = permisos.includes('movimientos.salida');
  const puedeCrear = permisos.includes('productos.crear');

  async function buscar(codigo) {
    setBuscando(true);
    setError('');
    setMensaje('');
    setCodigoBuscado(codigo);
    try {
      const r = await fetchConSesion('/api/scan/lookup?code=' + encodeURIComponent(codigo));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo buscar el producto');
      setResultado(j);
      setCantidad('1');
      setMotivo('');
    } catch (err) {
      setResultado(null);
      setError(err.message);
    } finally {
      setBuscando(false);
    }
  }

  useEffect(() => {
    registrarManejador('inventario', buscar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const producto = resultado && resultado.encontrado ? resultado.producto : null;
  const noEncontrado = resultado && resultado.ok && !resultado.encontrado;

  async function confirmar() {
    if (!producto) return;
    setError('');
    setMensaje('');
    const cant = Number(cantidad);
    if (!Number.isFinite(cant) || cant < 0 || (accion !== 'ajuste' && cant <= 0)) {
      setError(accion === 'ajuste' ? 'Escribe el conteo fisico (0 o mas).' : 'La cantidad debe ser mayor a cero.');
      return;
    }
    if (accion === 'ajuste' && !motivo.trim()) {
      setError('El ajuste necesita un motivo (merma, conteo, caducado…).');
      return;
    }
    setProcesando(true);
    try {
      const r = await fetchConSesion('/api/scan/movimiento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          producto_id: producto.id,
          tipo: accion,
          cantidad: cant,
          motivo: motivo.trim() || null,
          almacen_id: almacenId || null,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo registrar el movimiento');
      setMensaje(j.sin_cambio
        ? j.mensaje
        : `${accion === 'entrada' ? 'Entrada' : accion === 'salida' ? 'Salida' : 'Ajuste'} registrado. Stock ahora: ${j.stock_actual} ${producto.unidad}.`);
      // Refrescar producto y movimientos.
      await buscar(producto.codigo || codigoBuscado);
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesando(false);
    }
  }

  const botonAccion = (id, etiqueta, color) => (
    <button
      type="button"
      onClick={() => setAccion(id)}
      style={{
        flex: 1, padding: '16px 6px', fontSize: 16, fontWeight: 700, borderRadius: 12,
        border: accion === id ? `2px solid ${color}` : '1px solid #cbd5e1',
        background: accion === id ? color : '#fff',
        color: accion === id ? '#fff' : '#334155',
        cursor: 'pointer',
      }}
    >
      {etiqueta}
    </button>
  );

  return (
    <div>
      {buscando && <p style={{ color: '#555', textAlign: 'center' }}>Buscando “{codigoBuscado}”…</p>}
      {mensaje && (
        <div style={{ padding: 14, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, marginBottom: 14, fontSize: 15 }}>
          {mensaje}
        </div>
      )}
      {error && (
        <div style={{ padding: 14, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, marginBottom: 14, color: '#b91c1c', fontSize: 15 }}>
          {error}
        </div>
      )}

      {!resultado && !buscando && (
        <p style={{ color: '#64748b', textAlign: 'center', padding: '24px 8px' }}>
          Escanea un producto para ver su stock y registrar entradas, salidas o ajustes.
        </p>
      )}

      {noEncontrado && (
        puedeCrear ? (
          <AltaRapida
            codigo={codigoBuscado}
            almacenId={almacenId}
            onCreado={() => buscar(codigoBuscado)}
            onCancelar={() => setResultado(null)}
          />
        ) : (
          <div style={{ padding: 16, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12 }}>
            No se encontro ningun producto con el codigo <strong>{codigoBuscado}</strong> y tu rol no puede crear productos.
          </div>
        )
      )}

      {producto && (
        <div style={{ textAlign: 'left' }}>
          <div style={{ padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, marginBottom: 14 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 20 }}>{producto.nombre}</h3>
            <p style={{ margin: '0 0 10px', color: '#64748b', fontSize: 14 }}>
              Codigo: <strong>{producto.codigo || '—'}</strong>
              {producto.ubicacion ? ` · Ubicacion: ${producto.ubicacion}` : ''}
            </p>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>STOCK</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: producto.stock_actual > 0 ? '#16a34a' : '#dc2626' }}>
                  {producto.stock_actual} <span style={{ fontSize: 14 }}>{producto.unidad}</span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>PRECIO VENTA</div>
                <div style={{ fontSize: 26, fontWeight: 800 }}>${Number(producto.precio_venta || 0).toFixed(2)}</div>
              </div>
            </div>
            {resultado.stock_por_almacen && resultado.stock_por_almacen.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 14 }}>
                <strong>Por almacen:</strong>{' '}
                {resultado.stock_por_almacen.map((s) => `${s.almacen}: ${s.cantidad}`).join(' · ')}
              </div>
            )}
            {resultado.ultimos_movimientos && resultado.ultimos_movimientos.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 13, color: '#475569' }}>
                <strong>Ultimos movimientos:</strong>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  {resultado.ultimos_movimientos.slice(0, 5).map((m, i) => (
                    <li key={i}>
                      {m.tipo} · {m.cantidad} · {m.fecha ? String(m.fecha).slice(0, 10) : ''}
                      {m.observacion ? ` · ${m.observacion}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {(puedeEntrada || puedeSalida) ? (
            <div style={{ padding: 16, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                {puedeEntrada && botonAccion('entrada', 'Entrada', '#16a34a')}
                {puedeSalida && botonAccion('salida', 'Salida', '#dc2626')}
                {puedeEntrada && botonAccion('ajuste', 'Ajuste', '#d97706')}
              </div>
              <label style={{ display: 'block', fontSize: 13, color: '#64748b', marginBottom: 6 }}>
                {accion === 'ajuste' ? 'Conteo fisico final' : 'Cantidad'}
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                <button type="button" className="btn btn-secundario" style={{ width: 56, fontSize: 22 }}
                  onClick={() => setCantidad(String(Math.max(accion === 'ajuste' ? 0 : 1, (Number(cantidad) || 0) - 1)))}>
                  −
                </button>
                <input
                  type="number" inputMode="numeric" min="0" step="1" value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  style={{
                    flex: 1, textAlign: 'center', fontSize: 24, fontWeight: 700,
                    padding: '10px', border: '1px solid #cbd5e1', borderRadius: 10,
                  }}
                />
                <button type="button" className="btn btn-secundario" style={{ width: 56, fontSize: 22 }}
                  onClick={() => setCantidad(String((Number(cantidad) || 0) + 1))}>
                  +
                </button>
              </div>
              <input
                type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)}
                placeholder={accion === 'ajuste' ? 'Motivo del ajuste (obligatorio)' : 'Motivo o nota (opcional)'}
                style={{
                  width: '100%', marginTop: 10, padding: '12px', border: '1px solid #cbd5e1',
                  borderRadius: 10, fontSize: 15, boxSizing: 'border-box',
                }}
              />
              <button
                type="button" className="btn" onClick={confirmar} disabled={procesando}
                style={{ width: '100%', marginTop: 14, padding: '16px', fontSize: 17, fontWeight: 700 }}
              >
                {procesando ? 'Registrando…' : `Confirmar ${accion}`}
              </button>
            </div>
          ) : (
            <p style={{ color: '#64748b', fontSize: 14 }}>
              Tu rol es de solo consulta: puedes ver stock, no registrar movimientos.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
