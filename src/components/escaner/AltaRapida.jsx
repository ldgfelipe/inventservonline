'use client';

import { useState } from 'react';
import { fetchConSesion } from '@/lib/sesionCliente';

/**
 * Alta rapida de producto con el codigo escaneado, sin salir del
 * escaner. Crea el producto con stock 0 y, si se indica stock
 * inicial, registra la entrada por la ruta transaccional para que
 * el kardex nazca bien. Al terminar avisa con onCreado(producto).
 */
export default function AltaRapida({ codigo, almacenId, onCreado, onCancelar }) {
  const [nombre, setNombre] = useState('');
  const [precioVenta, setPrecioVenta] = useState('');
  const [costo, setCosto] = useState('');
  const [stockInicial, setStockInicial] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  async function guardar(e) {
    e.preventDefault();
    setError('');
    if (!nombre.trim()) { setError('Escribe el nombre del producto.'); return; }
    setGuardando(true);
    try {
      const r = await fetchConSesion('/api/productos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo,
          nombre: nombre.trim(),
          precio_venta: Number(precioVenta) || 0,
          precio_compra: Number(costo) || 0,
          stock_actual: 0,
          unidad: 'unidad',
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo crear el producto');

      const inicial = Number(stockInicial) || 0;
      if (inicial > 0) {
        const rm = await fetchConSesion('/api/scan/movimiento', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            producto_id: j.id,
            tipo: 'entrada',
            cantidad: inicial,
            motivo: 'Stock inicial (alta desde escaner)',
            almacen_id: almacenId || null,
          }),
        });
        const jm = await rm.json().catch(() => ({}));
        if (!rm.ok) throw new Error('Producto creado, pero la entrada inicial fallo: ' + (jm.error || 'error'));
      }

      onCreado({
        id: j.id,
        codigo,
        nombre: nombre.trim(),
        precio_venta: Number(precioVenta) || 0,
        precio_compra: Number(costo) || 0,
        stock_actual: inicial,
        unidad: 'unidad',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  const campo = {
    width: '100%', padding: '12px', border: '1px solid #cbd5e1',
    borderRadius: 8, fontSize: 16, boxSizing: 'border-box',
  };

  return (
    <form onSubmit={guardar} style={{
      textAlign: 'left', padding: 16, background: '#fffbeb',
      border: '1px solid #fde68a', borderRadius: 12,
    }}>
      <h3 style={{ margin: '0 0 4px', fontSize: 17 }}>Producto no registrado</h3>
      <p style={{ margin: '0 0 14px', color: '#555', fontSize: 14 }}>
        Codigo <strong>{codigo}</strong>. Dalo de alta aqui mismo y sigue operando.
      </p>
      <div style={{ display: 'grid', gap: 10 }}>
        <input style={campo} value={nombre} onChange={(e) => setNombre(e.target.value)}
          placeholder="Nombre del producto" autoFocus />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <input style={campo} type="number" inputMode="decimal" min="0" step="0.01"
            value={precioVenta} onChange={(e) => setPrecioVenta(e.target.value)}
            placeholder="Precio venta" />
          <input style={campo} type="number" inputMode="decimal" min="0" step="0.01"
            value={costo} onChange={(e) => setCosto(e.target.value)}
            placeholder="Costo (opcional)" />
        </div>
        <input style={campo} type="number" inputMode="numeric" min="0" step="1"
          value={stockInicial} onChange={(e) => setStockInicial(e.target.value)}
          placeholder="Stock inicial (opcional)" />
      </div>
      {error && <p style={{ color: '#b91c1c', fontSize: 14, margin: '10px 0 0' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <button className="btn" type="submit" disabled={guardando} style={{ flex: 1, padding: '14px', fontSize: 16 }}>
          {guardando ? 'Guardando…' : 'Crear producto'}
        </button>
        {onCancelar && (
          <button className="btn btn-secundario" type="button" onClick={onCancelar} style={{ padding: '14px' }}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
