'use client';

import { useState } from 'react';
import { fetchConSesion } from '@/lib/sesionCliente';
import { ESTILOS_TICKET, construirPruebaEscPos } from '@/lib/escaner/ticketTexto';
import {
  bluetoothDisponible, emparejarImpresora, imprimirBluetooth, nombreImpresora,
} from '@/lib/escaner/impresora';
import Ticket from './Ticket';

/**
 * Configuracion del escaner:
 * - Por dispositivo (localStorage): modo de entrada, almacen,
 *   impresora de salida, papel, copias, corte, cajon, auto-imprimir.
 * - Por empresa (BD via /api/scan/config): estilo de ticket, leyenda,
 *   QR y modo IVA. Solo admin/supervisor puede guardar lo de empresa;
 *   los demas lo ven en solo lectura pero si pueden previsualizar.
 */
export default function ConfigEscaner({
  configDispositivo, actualizarDispositivo,
  configTicket, setConfigTicket, empresa, almacenes, permisos,
}) {
  const [borradorTicket, setBorradorTicket] = useState(configTicket);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [impresora, setImpresora] = useState(nombreImpresora() || configDispositivo.impresoraNombre || '');
  const puedeConfigEmpresa = permisos.includes('config.ver');

  const seccion = {
    padding: 16, background: '#fff', border: '1px solid #e2e8f0',
    borderRadius: 12, marginBottom: 14, textAlign: 'left',
  };
  const titulo = { margin: '0 0 12px', fontSize: 17 };
  const campo = {
    width: '100%', padding: '12px', border: '1px solid #cbd5e1',
    borderRadius: 10, fontSize: 15, boxSizing: 'border-box',
  };

  function opcionRadio(nombre, valor, actual, etiqueta, alCambiar) {
    return (
      <label style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '12px',
        border: actual === valor ? '2px solid #2563eb' : '1px solid #e2e8f0',
        borderRadius: 10, marginBottom: 8, cursor: 'pointer', fontSize: 15,
      }}>
        <input type="radio" name={nombre} checked={actual === valor}
          onChange={() => alCambiar(valor)} style={{ width: 20, height: 20 }} />
        {etiqueta}
      </label>
    );
  }

  function opcionCheck(etiqueta, valor, alCambiar) {
    return (
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', fontSize: 15, cursor: 'pointer' }}>
        <input type="checkbox" checked={!!valor} onChange={(e) => alCambiar(e.target.checked)}
          style={{ width: 20, height: 20 }} />
        {etiqueta}
      </label>
    );
  }

  async function emparejar() {
    setError('');
    setMensaje('');
    try {
      const nombre = await emparejarImpresora();
      setImpresora(nombre);
      actualizarDispositivo({ impresoraNombre: nombre, salidaImpresora: 'bluetooth' });
      setMensaje('Impresora emparejada: ' + nombre);
    } catch (err) {
      setError(err.message);
    }
  }

  async function prueba() {
    setError('');
    setMensaje('');
    try {
      await imprimirBluetooth(construirPruebaEscPos(configDispositivo));
      setMensaje('Prueba enviada a la impresora.');
    } catch (err) {
      setError('No se pudo imprimir la prueba: ' + err.message);
    }
  }

  async function guardarTicketEmpresa() {
    setError('');
    setMensaje('');
    setGuardando(true);
    try {
      const r = await fetchConSesion('/api/scan/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket: borradorTicket }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo guardar');
      setConfigTicket(j.ticket);
      setBorradorTicket(j.ticket);
      setMensaje('Formato de ticket guardado para toda la empresa.');
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  const datosPrevia = {
    numero: 'V-000123',
    fecha: new Date().toISOString(),
    cajero: 'Cajero',
    empresa: { nombre: (empresa && empresa.nombre) || 'Mi negocio', rif: empresa && empresa.rif },
    items: [
      { nombre: 'Coca-Cola 600 ml', cantidad: 2, precio_unitario: 18, subtotal: 36 },
      { nombre: 'Pan dulce pieza', cantidad: 1, precio_unitario: 12.5, subtotal: 12.5 },
    ],
    subtotal: 48.5,
    descuento: 0,
    impuesto: 0,
    iva_incluido: borradorTicket.iva_modo === 'incluido' ? 6.69 : 0,
    total: 48.5,
    metodo_pago: 'efectivo',
    pago_recibido: 50,
    cambio: 1.5,
  };

  return (
    <div>
      {mensaje && (
        <div style={{ padding: 12, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, marginBottom: 14, fontSize: 15 }}>
          {mensaje}
        </div>
      )}
      {error && (
        <div style={{ padding: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, marginBottom: 14, color: '#b91c1c', fontSize: 15 }}>
          {error}
        </div>
      )}

      <section style={seccion}>
        <h3 style={titulo}>Entrada de códigos (este equipo)</h3>
        {opcionRadio('entrada', 'camara', configDispositivo.modoEntrada,
          'Cámara del celular', (v) => actualizarDispositivo({ modoEntrada: v }))}
        {opcionRadio('entrada', 'pistola', configDispositivo.modoEntrada,
          'Escáner pistola (USB o Bluetooth)', (v) => actualizarDispositivo({ modoEntrada: v }))}
        {opcionRadio('entrada', 'manual', configDispositivo.modoEntrada,
          'Manual (escribir el código)', (v) => actualizarDispositivo({ modoEntrada: v }))}
        {almacenes.length > 0 && (
          <>
            <label style={{ display: 'block', fontSize: 13, color: '#64748b', margin: '10px 0 6px' }}>
              Almacén de trabajo
            </label>
            <select style={campo} value={configDispositivo.almacenId || ''}
              onChange={(e) => actualizarDispositivo({ almacenId: e.target.value })}>
              <option value="">Principal / sin almacén</option>
              {almacenes.map((a) => (
                <option key={a.id} value={a.id}>{a.nombre}</option>
              ))}
            </select>
          </>
        )}
      </section>

      <section style={seccion}>
        <h3 style={titulo}>Impresora de salida (este equipo)</h3>
        {opcionRadio('salida', 'bluetooth', configDispositivo.salidaImpresora,
          'Térmica Bluetooth (ESC/POS)', (v) => actualizarDispositivo({ salidaImpresora: v }))}
        {opcionRadio('salida', 'sistema', configDispositivo.salidaImpresora,
          'Diálogo del sistema (AirPrint / impresora del equipo)',
          (v) => actualizarDispositivo({ salidaImpresora: v }))}
        {!bluetoothDisponible() && (
          <p style={{ fontSize: 13, color: '#b45309', margin: '4px 0 10px' }}>
            Este navegador no soporta Bluetooth web (pasa en iPhone). Usa el diálogo del sistema.
          </p>
        )}
        <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
          <button type="button" className="btn btn-secundario" onClick={emparejar}
            style={{ flex: 1, padding: '13px', fontSize: 15 }}>
            {impresora ? `Emparejada: ${impresora}` : 'Emparejar impresora'}
          </button>
          <button type="button" className="btn btn-secundario" onClick={prueba}
            style={{ flex: 1, padding: '13px', fontSize: 15 }}>
            Imprimir prueba
          </button>
        </div>
        <label style={{ display: 'block', fontSize: 13, color: '#64748b', margin: '10px 0 6px' }}>
          Ancho de papel
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          {[58, 80].map((ancho) => (
            <button key={ancho} type="button"
              onClick={() => actualizarDispositivo({ anchoPapel: ancho })}
              style={{
                flex: 1, padding: '12px', fontSize: 15, fontWeight: 700, borderRadius: 10,
                border: configDispositivo.anchoPapel === ancho ? '2px solid #2563eb' : '1px solid #cbd5e1',
                background: configDispositivo.anchoPapel === ancho ? '#2563eb' : '#fff',
                color: configDispositivo.anchoPapel === ancho ? '#fff' : '#334155', cursor: 'pointer',
              }}>
              {ancho} mm
            </button>
          ))}
        </div>
        <label style={{ display: 'block', fontSize: 13, color: '#64748b', margin: '12px 0 6px' }}>
          Copias por ticket
        </label>
        <select style={campo} value={configDispositivo.copias}
          onChange={(e) => actualizarDispositivo({ copias: Number(e.target.value) })}>
          <option value={1}>1 copia</option>
          <option value={2}>2 copias</option>
          <option value={3}>3 copias</option>
        </select>
        {opcionCheck('Imprimir automático al cobrar', configDispositivo.imprimirAutomatico,
          (v) => actualizarDispositivo({ imprimirAutomatico: v }))}
        {opcionCheck('Corte automático de papel (Bluetooth)', configDispositivo.corteAutomatico,
          (v) => actualizarDispositivo({ corteAutomatico: v }))}
        {opcionCheck('Abrir cajón de dinero al imprimir (Bluetooth)', configDispositivo.abrirCajon,
          (v) => actualizarDispositivo({ abrirCajon: v }))}
        <p style={{ fontSize: 12, color: '#64748b', margin: '8px 0 0' }}>
          Impresora de red por IP: el navegador no puede conectarse directo; llegará en una
          segunda fase con un puente local en la computadora del mostrador.
        </p>
      </section>

      <section style={seccion}>
        <h3 style={titulo}>Formato de ticket (toda la empresa)</h3>
        <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
          {ESTILOS_TICKET.map((estilo) => (
            <label key={estilo.id} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '12px',
              border: borradorTicket.estilo === estilo.id ? '2px solid #2563eb' : '1px solid #e2e8f0',
              borderRadius: 10, cursor: 'pointer',
            }}>
              <input type="radio" name="estilo" checked={borradorTicket.estilo === estilo.id}
                onChange={() => setBorradorTicket({ ...borradorTicket, estilo: estilo.id })}
                style={{ width: 20, height: 20 }} />
              <span>
                <strong>{estilo.nombre}</strong>
                <span style={{ display: 'block', fontSize: 13, color: '#64748b' }}>{estilo.descripcion}</span>
              </span>
            </label>
          ))}
        </div>
        <label style={{ display: 'block', fontSize: 13, color: '#64748b', marginBottom: 6 }}>
          Leyenda al pie del ticket
        </label>
        <input style={campo} value={borradorTicket.leyenda}
          onChange={(e) => setBorradorTicket({ ...borradorTicket, leyenda: e.target.value })}
          placeholder="Gracias por su compra" maxLength={120} />
        <label style={{ display: 'block', fontSize: 13, color: '#64748b', margin: '12px 0 6px' }}>
          Código QR en el ticket
        </label>
        <select style={campo} value={borradorTicket.qr_modo}
          onChange={(e) => setBorradorTicket({ ...borradorTicket, qr_modo: e.target.value })}>
          <option value="folio">Folio y total de la venta</option>
          <option value="url">inventser.online</option>
          <option value="ninguno">Sin QR</option>
        </select>
        <label style={{ display: 'block', fontSize: 13, color: '#64748b', margin: '12px 0 6px' }}>
          IVA en precios (tasa de la empresa: {empresa ? (empresa.tasa_iva || 0) : 0}%)
        </label>
        <select style={campo} value={borradorTicket.iva_modo}
          onChange={(e) => setBorradorTicket({ ...borradorTicket, iva_modo: e.target.value })}>
          <option value="incluido">El precio ya incluye IVA (se desglosa en el ticket)</option>
          <option value="agregado">El IVA se agrega al total</option>
        </select>

        <div style={{ margin: '16px 0', border: '1px dashed #cbd5e1', borderRadius: 8, padding: 8, background: '#f8fafc' }}>
          <Ticket
            datos={datosPrevia}
            configEmpresa={borradorTicket}
            anchoPapel={configDispositivo.anchoPapel}
            esPrevia
          />
        </div>

        {puedeConfigEmpresa ? (
          <button type="button" className="btn" onClick={guardarTicketEmpresa} disabled={guardando}
            style={{ width: '100%', padding: '15px', fontSize: 16, fontWeight: 700 }}>
            {guardando ? 'Guardando…' : 'Guardar formato para la empresa'}
          </button>
        ) : (
          <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>
            Solo un administrador o supervisor puede guardar el formato de la empresa.
            Puedes ver la vista previa; lo de este equipo sí se guarda al momento.
          </p>
        )}
      </section>
    </div>
  );
}
