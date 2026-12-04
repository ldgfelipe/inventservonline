'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import GoogleTranslate from '@/components/GoogleTranslate';
import Footer from '@/components/Footer';
import { asegurarSesion, leerSesion, fetchConSesion } from '@/lib/sesionCliente';

/**
 * Escáner de códigos en el navegador (2026-12-03).
 * No hay app todavía: la app Android no está terminada, así que el
 * escáner funciona directo en el navegador con la cámara del equipo
 * o del móvil, sin instalar nada. Requiere HTTPS (producción lo es)
 * y permiso de cámara.
 *
 * Detección: BarcodeDetector nativo del navegador (Chrome/Edge en
 * Android y escritorio), que lee QR, EAN-13/8, UPC, CODE128 y CODE39.
 * Si el navegador no lo tiene (p. ej. Safari en iPhone), queda la
 * búsqueda manual por código, que también sirve con un lector USB
 * (esos lectores "teclean" el código como si fuera teclado).
 *
 * SOLO administradores generales del sitio (super_admin): un usuario
 * sin super_admin ve solo el aviso de acceso restringido.
 */
const FORMATOS = [
  'qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e',
  'code_128', 'code_39', 'code_93', 'itf', 'codabar',
];

export default function ScanPage() {
  const [sessionStatus, setSessionStatus] = useState('cargando');
  const [usuarioNombre, setUsuarioNombre] = useState('');
  const [escaneando, setEscaneando] = useState(false);
  const [soportado, setSoportado] = useState(null);
  const [errorCamara, setErrorCamara] = useState('');
  const [codigoManual, setCodigoManual] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [ultimoCodigo, setUltimoCodigo] = useState('');

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const intervaloRef = useRef(null);
  const detectorRef = useRef(null);

  useEffect(() => {
    (async () => {
      await asegurarSesion();
      const s = leerSesion();
      const token = s && s.access_token;
      if (!token) { setSessionStatus('sin-sesion'); return; }
      try {
        const r = await fetchConSesion('/api/auth/sesion', { cache: 'no-store' });
        if (!r.ok) { setSessionStatus('sin-sesion'); return; }
        const j = await r.json();
        const u = j.usuario;
        setUsuarioNombre(u.nombre || u.usuario || '');
        if (u.super_admin) setSessionStatus('super'); else setSessionStatus('usuario');
      } catch { setSessionStatus('sin-sesion'); }
    })();
  }, []);

  useEffect(() => {
    // El navegador tiene detector nativo de códigos de barras/QR.
    setSoportado(typeof window !== 'undefined' && 'BarcodeDetector' in window);
    return () => detenerCamara();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function detenerCamara() {
    if (intervaloRef.current) { clearInterval(intervaloRef.current); intervaloRef.current = null; }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setEscaneando(false);
  }

  async function iniciarCamara() {
    setErrorCamara('');
    setResultado(null);
    if (!('BarcodeDetector' in window)) {
      setErrorCamara('Este navegador no tiene detector de códigos integrado. Prueba con Chrome o Edge, o escribe el código abajo.');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorCamara('La cámara no está disponible en este navegador o la página no es segura (se necesita HTTPS).');
      return;
    }
    try {
      detectorRef.current = new window.BarcodeDetector({ formats: FORMATOS });
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setEscaneando(true);
      intervaloRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codigos = await detectorRef.current.detect(videoRef.current);
          if (codigos && codigos.length > 0 && codigos[0].rawValue) {
            const valor = String(codigos[0].rawValue);
            detenerCamara();
            buscarCodigo(valor);
          }
        } catch { /* un frame sin código no es error */ }
      }, 250);
    } catch (err) {
      if (err && err.name === 'NotAllowedError') {
        setErrorCamara('Permiso de cámara denegado. Actívalo en el navegador y vuelve a intentarlo.');
      } else if (err && err.name === 'NotFoundError') {
        setErrorCamara('No se encontró ninguna cámara en este equipo.');
      } else {
        setErrorCamara('No se pudo abrir la cámara: ' + (err.message || 'error desconocido'));
      }
    }
  }

  async function buscarCodigo(codigo) {
    const limpio = String(codigo || '').trim();
    if (!limpio) return;
    setBuscando(true);
    setUltimoCodigo(limpio);
    setResultado(null);
    try {
      const r = await fetchConSesion('/api/scan/lookup?code=' + encodeURIComponent(limpio));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo buscar el producto');
      setResultado(j);
    } catch (err) {
      setResultado({ ok: false, error: err.message });
    } finally {
      setBuscando(false);
    }
  }

  function buscarManual(e) {
    e.preventDefault();
    buscarCodigo(codigoManual);
  }

  const producto = resultado && resultado.encontrado ? resultado.producto : null;

  return (
    <>
      <header className="landing-header">
        <Link href="/" className="landing-marca" aria-label="inventserOnline">
          <img src="/logo.png" alt="inventserOnline" className="landing-logo" width="96" height="52" />
          <span className="landing-tagline">Sistema de Inventarios</span>
        </Link>
        <nav style={{ display: 'flex', gap: 14, alignItems: 'center', marginLeft: 'auto' }}>
          {sessionStatus !== 'sin-sesion' && <Link className="btn" href="/panel">Ir al panel</Link>}
          <GoogleTranslate />
        </nav>
      </header>

      <main style={{ maxWidth: 560, margin: '32px auto 48px', padding: '0 20px', textAlign: 'center' }}>
        <h1 style={{ fontSize: 24, margin: '0 0 12px' }}>Scanner de Códigos</h1>

        {sessionStatus === 'cargando' && <p style={{ color: '#555' }}>Verificando tu sesión…</p>}

        {sessionStatus === 'sin-sesion' && (
          <>
            <p style={{ color: '#555', margin: '0 0 16px' }}>Para usar el escáner necesitas iniciar sesión.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link className="btn" href="/entrar">Iniciar sesión</Link>
              <Link className="btn btn-secundario" href="/registro">Crear cuenta</Link>
            </div>
          </>
        )}

        {sessionStatus === 'usuario' && (
          <>
            <p style={{ color: '#555', margin: '0 0 16px' }}>
              Esta sección es solo para administradores generales del sitio.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link className="btn" href="/panel">Ir al panel</Link>
            </div>
          </>
        )}

        {sessionStatus === 'super' && (
          <>
            <p style={{ color: '#555', margin: '0 0 20px' }}>
              Escanea con la cámara, directo en el navegador y sin instalar nada.
              {usuarioNombre ? ` Sesión: ${usuarioNombre}.` : ''}
            </p>

            {/* Cámara */}
            <div style={{ marginBottom: 16, padding: 16, background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8 }}>
              {!escaneando ? (
                <>
                  <button className="btn" onClick={iniciarCamara} disabled={buscando}>
                    📷 Abrir cámara y escanear
                  </button>
                  {soportado === false && (
                    <p style={{ margin: '12px 0 0', fontSize: 13, color: '#64748b' }}>
                      Este navegador no tiene detector de códigos integrado.
                      Usa Chrome o Edge, o busca por código abajo.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    style={{ width: '100%', maxHeight: 320, borderRadius: 8, background: '#000' }}
                    playsInline
                    muted
                  />
                  <p style={{ margin: '12px 0', fontSize: 14, color: '#1e40af' }}>
                    Apunta la cámara al código de barras o QR…
                  </p>
                  <button className="btn btn-secundario" onClick={detenerCamara}>
                    Detener cámara
                  </button>
                </>
              )}
              {errorCamara && (
                <p style={{ margin: '12px 0 0', fontSize: 13, color: '#b91c1c' }}>{errorCamara}</p>
              )}
            </div>

            {/* Código manual (también sirve con lector USB) */}
            <form onSubmit={buscarManual} style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              <input
                type="text"
                value={codigoManual}
                onChange={(e) => setCodigoManual(e.target.value)}
                placeholder="O escribe el código y pulsa Buscar"
                autoComplete="off"
                style={{ flex: 1, padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 15 }}
              />
              <button className="btn" type="submit" disabled={buscando || !codigoManual.trim()}>
                {buscando ? 'Buscando…' : 'Buscar'}
              </button>
            </form>

            {/* Resultado */}
            {buscando && <p style={{ color: '#555' }}>Buscando “{ultimoCodigo}”…</p>}

            {resultado && resultado.error && (
              <div style={{ textAlign: 'left', padding: 16, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, marginBottom: 16 }}>
                <p style={{ margin: 0, color: '#b91c1c' }}>No se pudo buscar: {resultado.error}</p>
              </div>
            )}

            {resultado && resultado.ok && !resultado.encontrado && (
              <div style={{ textAlign: 'left', padding: 16, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, marginBottom: 16 }}>
                <p style={{ margin: '0 0 8px' }}>No se encontró ningún producto con el código <strong>{ultimoCodigo}</strong>.</p>
                <button className="btn btn-secundario" onClick={() => { setResultado(null); setCodigoManual(''); }}>
                  Escanear otro código
                </button>
              </div>
            )}

            {producto && (
              <div style={{ textAlign: 'left', padding: 16, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, marginBottom: 16 }}>
                <h3 style={{ margin: '0 0 4px' }}>{producto.nombre}</h3>
                <p style={{ margin: '0 0 12px', color: '#555' }}>
                  Código: <strong>{producto.codigo || '—'}</strong>
                  {producto.ubicacion ? ` · Ubicación: ${producto.ubicacion}` : ''}
                </p>
                <p style={{ margin: '0 0 4px' }}>Stock actual: <strong>{producto.stock_actual} {producto.unidad}</strong></p>
                <p style={{ margin: '0 0 12px' }}>Precio de venta: <strong>${Number(producto.precio_venta || 0).toFixed(2)}</strong></p>
                {resultado.stock_por_almacen && resultado.stock_por_almacen.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <strong>Stock por almacén:</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                      {resultado.stock_por_almacen.map((s, i) => (
                        <li key={i}>{s.almacen}: {s.cantidad}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {resultado.ultimos_movimientos && resultado.ultimos_movimientos.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <strong>Últimos movimientos:</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                      {resultado.ultimos_movimientos.slice(0, 5).map((m, i) => (
                        <li key={i}>{m.tipo} · {m.cantidad} · {m.fecha ? String(m.fecha).slice(0, 10) : ''}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button className="btn" onClick={() => { setResultado(null); setCodigoManual(''); iniciarCamara(); }}>
                    Escanear otro código
                  </button>
                  <Link className="btn btn-secundario" href="/panel">Ir al panel</Link>
                </div>
              </div>
            )}

            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>
              La app Android aún no está terminada; mientras tanto el escáner
              funciona aquí, en el navegador. Funciona en Chrome y Edge
              (Android y escritorio); en otros navegadores usa la búsqueda por código.
            </p>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link className="btn btn-secundario" href="/etiquetas">Generar etiquetas</Link>
            </div>
          </>
        )}
      </main>

      <Footer />
    </>
  );
}
