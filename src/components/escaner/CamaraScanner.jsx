'use client';

import { useEffect, useRef, useState } from 'react';
import { avisarEscaneo } from '@/lib/escaner/configDispositivo';

/**
 * Camara del escaner movil.
 *
 * - Android/Chrome y escritorio: BarcodeDetector nativo (rapido,
 *   sin librerias).
 * - iPhone/Safari y navegadores sin BarcodeDetector: respaldo con
 *   @zxing/browser, cargado solo cuando hace falta (import dinamico)
 *   para no pesar en los equipos que no lo necesitan.
 *
 * Escaneo continuo: al detectar un codigo avisa con vibracion/pitido
 * y llama onCodigo. El mismo codigo se ignora durante 1.2 s para no
 * duplicar por el mismo encuadre; despues se puede volver a escanear
 * (en venta, escanear dos veces suma cantidad).
 */
const FORMATOS = [
  'qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e',
  'code_128', 'code_39', 'code_93', 'itf', 'codabar',
];

export default function CamaraScanner({ activo, onCodigo }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const intervaloRef = useRef(null);
  const lectorZxingRef = useRef(null);
  const ultimoRef = useRef({ codigo: '', cuando: 0 });
  const onCodigoRef = useRef(onCodigo);
  onCodigoRef.current = onCodigo;

  const [error, setError] = useState('');
  const [motor, setMotor] = useState('');
  const [linterna, setLinterna] = useState(false);
  const [hayLinterna, setHayLinterna] = useState(false);

  function entregar(codigo) {
    const limpio = String(codigo || '').trim();
    if (!limpio) return;
    const ahora = Date.now();
    if (ultimoRef.current.codigo === limpio && ahora - ultimoRef.current.cuando < 1200) return;
    ultimoRef.current = { codigo: limpio, cuando: ahora };
    avisarEscaneo(true);
    onCodigoRef.current(limpio);
  }

  function detener() {
    if (intervaloRef.current) { clearInterval(intervaloRef.current); intervaloRef.current = null; }
    if (lectorZxingRef.current) {
      try { lectorZxingRef.current.stop(); } catch { /* ya detenido */ }
      lectorZxingRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setLinterna(false);
    setHayLinterna(false);
  }

  async function iniciar() {
    setError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('La camara no esta disponible aqui. Se necesita HTTPS y un navegador compatible; usa el modo pistola o manual.');
      return;
    }
    try {
      if ('BarcodeDetector' in window) {
        setMotor('nativo');
        const detector = new window.BarcodeDetector({ formats: FORMATOS });
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        streamRef.current = stream;
        revisarLinterna(stream);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        intervaloRef.current = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codigos = await detector.detect(videoRef.current);
            if (codigos && codigos.length > 0 && codigos[0].rawValue) {
              entregar(codigos[0].rawValue);
            }
          } catch { /* un frame sin codigo no es error */ }
        }, 220);
      } else {
        // Respaldo ZXing (iOS/Safari): se carga solo en este caso.
        setMotor('zxing');
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const lector = new BrowserMultiFormatReader();
        lectorZxingRef.current = lector;
        await lector.decodeFromVideoDevice(undefined, videoRef.current, (resultado) => {
          if (resultado) entregar(resultado.getText());
        });
        const stream = videoRef.current && videoRef.current.srcObject;
        if (stream) { streamRef.current = stream; revisarLinterna(stream); }
      }
    } catch (err) {
      if (err && err.name === 'NotAllowedError') {
        setError('Permiso de camara denegado. Activalo en el navegador y vuelve a intentarlo.');
      } else if (err && err.name === 'NotFoundError') {
        setError('No se encontro ninguna camara en este equipo.');
      } else {
        setError('No se pudo abrir la camara: ' + ((err && err.message) || 'error desconocido'));
      }
    }
  }

  function revisarLinterna(stream) {
    try {
      const pista = stream.getVideoTracks()[0];
      const capacidades = pista && pista.getCapabilities ? pista.getCapabilities() : {};
      setHayLinterna(!!capacidades.torch);
    } catch { setHayLinterna(false); }
  }

  async function alternarLinterna() {
    try {
      const pista = streamRef.current && streamRef.current.getVideoTracks()[0];
      if (!pista) return;
      await pista.applyConstraints({ advanced: [{ torch: !linterna }] });
      setLinterna(!linterna);
    } catch { /* linterna no disponible */ }
  }

  useEffect(() => {
    if (activo) iniciar();
    else detener();
    return () => detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo]);

  if (!activo) return null;

  return (
    <div>
      <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', background: '#000' }}>
        <video
          ref={videoRef}
          style={{ width: '100%', maxHeight: 300, display: 'block', objectFit: 'cover' }}
          playsInline
          muted
        />
        <div style={{
          position: 'absolute', inset: '18% 8%', border: '2px solid rgba(255,255,255,.85)',
          borderRadius: 12, pointerEvents: 'none',
        }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <span style={{ fontSize: 13, color: '#64748b' }}>
          Apunta al codigo de barras o QR{motor === 'zxing' ? ' (lector compatible)' : ''}
        </span>
        {hayLinterna && (
          <button type="button" className="btn btn-secundario" onClick={alternarLinterna} style={{ padding: '6px 12px' }}>
            {linterna ? 'Apagar luz' : 'Linterna'}
          </button>
        )}
      </div>
      {error && (
        <div style={{ marginTop: 10, padding: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#b91c1c', fontSize: 14 }}>
          {error}
        </div>
      )}
    </div>
  );
}
