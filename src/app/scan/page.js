'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { asegurarSesion, leerSesion, fetchConSesion } from '@/lib/sesionCliente';
import {
  leerConfigDispositivo, guardarConfigDispositivo,
} from '@/lib/escaner/configDispositivo';
import CamaraScanner from '@/components/escaner/CamaraScanner';
import { usePistola } from '@/components/escaner/usePistola';
import ModoInventario from '@/components/escaner/ModoInventario';
import ModoVenta from '@/components/escaner/ModoVenta';
import ConfigEscaner from '@/components/escaner/ConfigEscaner';

/**
 * Escaner movil de Inventser (PWA instalable).
 *
 * Antes /scan era solo para super_admin; desde la V1 del escaner
 * movil es para CUALQUIER usuario logeado, en todos los paquetes.
 * Lo que cada quien puede hacer lo mandan los permisos de su rol
 * (consulta, movimientos, venta, configuracion), validados tambien
 * en el servidor en cada ruta /api/scan/*.
 *
 * Entrada configurable por dispositivo: camara, pistola HID o manual.
 * Pestanas: Inventario, Venta rapida y Configuracion (impresora y
 * formato de ticket).
 */
export default function ScanPage() {
  const [estado, setEstado] = useState('cargando'); // cargando | sin-sesion | listo
  const [usuario, setUsuario] = useState(null);
  const [empresa, setEmpresa] = useState(null);
  const [configTicket, setConfigTicket] = useState(null);
  const [almacenes, setAlmacenes] = useState([]);
  const [pestana, setPestana] = useState('inventario');
  const [configDispositivo, setConfigDispositivo] = useState(null);
  const [codigoManual, setCodigoManual] = useState('');
  const [eventoInstalar, setEventoInstalar] = useState(null);
  const manejadoresRef = useRef({});

  useEffect(() => {
    setConfigDispositivo(leerConfigDispositivo());
    const alInstalar = (e) => { e.preventDefault(); setEventoInstalar(e); };
    window.addEventListener('beforeinstallprompt', alInstalar);
    return () => window.removeEventListener('beforeinstallprompt', alInstalar);
  }, []);

  useEffect(() => {
    (async () => {
      await asegurarSesion();
      const s = leerSesion();
      if (!s || !s.access_token) { setEstado('sin-sesion'); return; }
      try {
        const r = await fetchConSesion('/api/auth/sesion', { cache: 'no-store' });
        if (!r.ok) { setEstado('sin-sesion'); return; }
        const j = await r.json();
        setUsuario(j.usuario);

        const [rConfig, rAlmacenes] = await Promise.all([
          fetchConSesion('/api/scan/config'),
          fetchConSesion('/api/almacenes'),
        ]);
        if (rConfig.ok) {
          const jc = await rConfig.json();
          setEmpresa(jc.empresa);
          setConfigTicket(jc.ticket);
        }
        if (rAlmacenes.ok) {
          const ja = await rAlmacenes.json();
          setAlmacenes((ja.almacenes || []).filter((a) => a.activo !== false));
        }
        setEstado('listo');
      } catch {
        setEstado('sin-sesion');
      }
    })();
  }, []);

  function actualizarDispositivo(parcial) {
    setConfigDispositivo(guardarConfigDispositivo(parcial));
  }

  function registrarManejador(modo, fn) {
    manejadoresRef.current[modo] = fn;
  }

  function entregarCodigo(codigo) {
    const fn = manejadoresRef.current[pestana];
    if (fn) fn(codigo);
  }

  const modoEntrada = configDispositivo ? configDispositivo.modoEntrada : 'camara';
  const enOperacion = pestana === 'inventario' || pestana === 'venta';
  usePistola(estado === 'listo' && enOperacion && modoEntrada === 'pistola', entregarCodigo);

  async function instalar() {
    if (!eventoInstalar) return;
    eventoInstalar.prompt();
    await eventoInstalar.userChoice;
    setEventoInstalar(null);
  }

  if (estado === 'cargando' || !configDispositivo) {
    return (
      <main style={{ maxWidth: 560, margin: '48px auto', padding: '0 20px', textAlign: 'center' }}>
        <p style={{ color: '#555' }}>Verificando tu sesión…</p>
      </main>
    );
  }

  if (estado === 'sin-sesion') {
    return (
      <main style={{ maxWidth: 560, margin: '48px auto', padding: '0 20px', textAlign: 'center' }}>
        <h1 style={{ fontSize: 24 }}>Inventser Escáner</h1>
        <p style={{ color: '#555' }}>
          Para usar el escáner necesitas iniciar sesión. Al entrar regresas directo aquí.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link className="btn" href="/entrar?siguiente=/scan">Iniciar sesión</Link>
          <Link className="btn btn-secundario" href="/registro">Crear cuenta</Link>
        </div>
      </main>
    );
  }

  const permisos = (usuario && usuario.permisos) || [];
  const almacenId = configDispositivo.almacenId || '';

  const botonPestana = (id, etiqueta) => (
    <button
      type="button"
      onClick={() => setPestana(id)}
      style={{
        flex: 1, padding: '14px 4px', fontSize: 15, fontWeight: 700,
        background: pestana === id ? '#2563eb' : '#fff',
        color: pestana === id ? '#fff' : '#334155',
        border: 'none', cursor: 'pointer',
      }}
    >
      {etiqueta}
    </button>
  );

  return (
    <div style={{ minHeight: '100dvh', background: '#f5f7fa', paddingBottom: 76 }}>
      <header style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px',
        background: '#fff', borderBottom: '1px solid #e2e8f0',
        position: 'sticky', top: 0, zIndex: 10,
      }}>
        <img src="/logo.png" alt="Inventser" width="72" height="39" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {empresa ? empresa.nombre : 'Inventser Escáner'}
          </div>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {usuario ? (usuario.nombre || usuario.usuario || '') : ''}
          </div>
        </div>
        {eventoInstalar && (
          <button type="button" className="btn" onClick={instalar} style={{ padding: '9px 14px' }}>
            Instalar app
          </button>
        )}
        <Link className="btn btn-secundario" href="/panel" style={{ padding: '9px 14px' }}>
          Panel
        </Link>
      </header>

      <main style={{ maxWidth: 560, margin: '0 auto', padding: '16px 16px 8px' }}>
        {enOperacion && (
          <section style={{
            padding: 14, background: '#fff', border: '1px solid #e2e8f0',
            borderRadius: 12, marginBottom: 14,
          }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              {[['camara', 'Cámara'], ['pistola', 'Pistola'], ['manual', 'Manual']].map(([id, etiqueta]) => (
                <button key={id} type="button"
                  onClick={() => actualizarDispositivo({ modoEntrada: id })}
                  style={{
                    flex: 1, padding: '11px 4px', fontSize: 14, fontWeight: 700, borderRadius: 10,
                    border: modoEntrada === id ? '2px solid #2563eb' : '1px solid #cbd5e1',
                    background: modoEntrada === id ? '#2563eb' : '#fff',
                    color: modoEntrada === id ? '#fff' : '#334155', cursor: 'pointer',
                  }}>
                  {etiqueta}
                </button>
              ))}
            </div>

            {modoEntrada === 'camara' && (
              <CamaraScanner activo onCodigo={entregarCodigo} />
            )}
            {modoEntrada === 'pistola' && (
              <p style={{ margin: 0, textAlign: 'center', color: '#475569', fontSize: 15, padding: '14px 4px' }}>
                Listo para la pistola: apunta y dispara, el código entra solo.
              </p>
            )}
            {modoEntrada === 'manual' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (codigoManual.trim()) {
                    entregarCodigo(codigoManual.trim());
                    setCodigoManual('');
                  }
                }}
                style={{ display: 'flex', gap: 8 }}
              >
                <input
                  type="text" value={codigoManual}
                  onChange={(e) => setCodigoManual(e.target.value)}
                  placeholder="Escribe el código"
                  autoComplete="off" autoFocus
                  style={{
                    flex: 1, padding: '13px', border: '1px solid #cbd5e1',
                    borderRadius: 10, fontSize: 16, boxSizing: 'border-box',
                  }}
                />
                <button className="btn" type="submit" disabled={!codigoManual.trim()}
                  style={{ padding: '13px 20px', fontSize: 15 }}>
                  Buscar
                </button>
              </form>
            )}
          </section>
        )}

        {/* Inventario y Venta quedan montados: cambiar de pestana no
            pierde el carrito ni el producto en pantalla. */}
        <div style={{ display: pestana === 'inventario' ? 'block' : 'none' }}>
          <ModoInventario
            registrarManejador={registrarManejador}
            permisos={permisos}
            almacenId={almacenId}
          />
        </div>
        {configTicket && (
          <div style={{ display: pestana === 'venta' ? 'block' : 'none' }}>
            <ModoVenta
              registrarManejador={registrarManejador}
              permisos={permisos}
              almacenId={almacenId}
              configDispositivo={configDispositivo}
              configTicket={configTicket}
            />
          </div>
        )}
        {pestana === 'config' && configTicket && (
          <ConfigEscaner
            configDispositivo={configDispositivo}
            actualizarDispositivo={actualizarDispositivo}
            configTicket={configTicket}
            setConfigTicket={setConfigTicket}
            empresa={empresa}
            almacenes={almacenes}
            permisos={permisos}
          />
        )}
      </main>

      <nav style={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 10,
        display: 'flex', background: '#fff', borderTop: '1px solid #e2e8f0',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}>
        {botonPestana('inventario', 'Inventario')}
        {botonPestana('venta', 'Venta rápida')}
        {botonPestana('config', 'Configuración')}
      </nav>
    </div>
  );
}
