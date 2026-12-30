'use client';

import { useEffect, useState } from 'react';
import { dinero, fechaHora, nombreMetodo, contenidoQr } from '@/lib/escaner/ticketTexto';

/**
 * Ticket en HTML: sirve para la vista previa en pantalla y para la
 * impresion por dialogo del sistema (AirPrint en iPhone, impresora
 * de escritorio). El diseno refleja el de ticketTexto.js (ESC/POS)
 * para que el papel se vea igual salga por donde salga.
 *
 * Para imprimir: el padre renderiza este componente dentro de un
 * contenedor con id "ticket-imprimible" y llama window.print(); el
 * CSS de abajo oculta todo lo demas y fija el ancho 58/80 mm.
 */
export default function Ticket({ datos, configEmpresa, anchoPapel = 80, copias = 1, esPrevia = false }) {
  const estilo = (configEmpresa && configEmpresa.estilo) || 'clasico';
  const empresa = datos.empresa || {};
  const [qrUrl, setQrUrl] = useState('');
  const qrContenido = contenidoQr(datos, configEmpresa);

  useEffect(() => {
    let vivo = true;
    if (!qrContenido) { setQrUrl(''); return undefined; }
    import('qrcode')
      .then((mod) => mod.default.toDataURL(qrContenido, { width: 220, margin: 1 }))
      .then((url) => { if (vivo) setQrUrl(url); })
      .catch(() => { if (vivo) setQrUrl(''); });
    return () => { vivo = false; };
  }, [qrContenido]);

  const anchoMm = anchoPapel === 58 ? 58 : 80;
  const compacto = estilo === 'compacto';
  const fuente = compacto ? 11 : 13;

  const base = {
    width: anchoMm + 'mm',
    maxWidth: '100%',
    margin: '0 auto',
    background: '#fff',
    color: '#111',
    fontFamily: estilo === 'moderno' || estilo === 'minimalista'
      ? 'system-ui, sans-serif'
      : "'Courier New', monospace",
    fontSize: fuente,
    lineHeight: compacto ? 1.35 : 1.5,
    padding: '10px 8px',
    boxSizing: 'border-box',
  };

  function separador(caracter) {
    if (estilo === 'minimalista') return <div style={{ height: 6 }} />;
    return (
      <div style={{ overflow: 'hidden', whiteSpace: 'nowrap', color: '#555' }}>
        {caracter.repeat(64)}
      </div>
    );
  }

  function par(izquierda, derecha, negrita = false) {
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: negrita ? 700 : 400 }}>
        <span>{izquierda}</span>
        <span style={{ whiteSpace: 'nowrap' }}>{derecha}</span>
      </div>
    );
  }

  function unTicket(clave) {
    return (
      <div key={clave} style={base} className="ticket-hoja">
        {esPrevia && (
          <div style={{ textAlign: 'center', color: '#b45309', fontWeight: 700, marginBottom: 6 }}>
            VISTA PREVIA
          </div>
        )}
        <div style={{ textAlign: 'center' }}>
          <div style={{
            fontWeight: 800,
            fontSize: estilo === 'moderno' || estilo === 'abarrotes' ? 22 : compacto ? 14 : 17,
            lineHeight: 1.2,
          }}>
            {empresa.nombre || 'Inventser'}
          </div>
          {empresa.rif && <div>RFC: {empresa.rif}</div>}
        </div>
        {estilo === 'clasico' && separador('=')}
        {estilo === 'abarrotes' && separador('*')}
        {par('Folio: ' + (datos.numero || '-'), fechaHora(datos.fecha))}
        {datos.cajero && <div>Cajero: {datos.cajero}</div>}
        {separador('-')}

        {(datos.items || []).map((item, i) => (
          compacto ? (
            <div key={i}>{par(`${item.cantidad} x ${item.nombre}`, dinero(item.subtotal))}</div>
          ) : (
            <div key={i}>
              <div>{item.nombre}</div>
              {par(`  ${item.cantidad} x ${dinero(item.precio_unitario)}`, dinero(item.subtotal))}
            </div>
          )
        ))}
        {separador('-')}

        {par('Subtotal', dinero(datos.subtotal))}
        {Number(datos.descuento) > 0 && par('Descuento', '-' + dinero(datos.descuento))}
        {Number(datos.impuesto) > 0 && par('IVA', dinero(datos.impuesto))}
        {Number(datos.iva_incluido) > 0 && par('IVA incluido', dinero(datos.iva_incluido))}
        <div style={{
          display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: 800,
          fontSize: estilo === 'abarrotes' || estilo === 'moderno' ? 22 : 16,
        }}>
          <span>TOTAL</span>
          <span>{dinero(datos.total)}</span>
        </div>
        {par('Pago: ' + nombreMetodo(datos.metodo_pago), '')}
        {datos.metodo_pago === 'efectivo' && datos.pago_recibido != null && (
          <>
            {par('Recibido', dinero(datos.pago_recibido))}
            {par('Cambio', dinero(datos.cambio))}
          </>
        )}

        {estilo === 'clasico' && separador('=')}
        {qrUrl && (
          <div style={{ textAlign: 'center', margin: '8px 0' }}>
            <img src={qrUrl} alt="QR del ticket" width="110" height="110" />
          </div>
        )}
        <div style={{ textAlign: 'center' }}>
          {configEmpresa && configEmpresa.leyenda && <div>{configEmpresa.leyenda}</div>}
          <div>inventser.online</div>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #ticket-imprimible, #ticket-imprimible * { visibility: visible !important; }
          #ticket-imprimible {
            position: absolute; left: 0; top: 0; width: ${anchoMm}mm;
          }
          .ticket-hoja { page-break-after: always; }
          @page { size: ${anchoMm}mm auto; margin: 0; }
        }
      `}</style>
      {Array.from({ length: Math.max(1, copias) }, (_, i) => unTicket(i))}
    </>
  );
}
