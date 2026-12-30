'use client';

import { useEffect, useRef } from 'react';
import { avisarEscaneo } from '@/lib/escaner/configDispositivo';

/**
 * Captura de escaner pistola (USB o Bluetooth en modo teclado/HID).
 *
 * Esos lectores "teclean" el codigo muy rapido y terminan con Enter.
 * Se escucha el teclado global: una rafaga de caracteres con menos
 * de 40 ms entre teclas, de al menos 4 caracteres y cerrada con
 * Enter, se trata como escaneo aunque no haya ningun campo enfocado.
 *
 * No interfiere con inputs normales: si el foco esta en un input,
 * textarea o select, no se captura nada (ahi manda el campo), y una
 * persona tecleando a ritmo humano nunca llega a 40 ms por tecla.
 */
export function usePistola(activo, onCodigo) {
  const onCodigoRef = useRef(onCodigo);
  onCodigoRef.current = onCodigo;

  useEffect(() => {
    if (!activo) return undefined;
    let buffer = '';
    let ultimaTecla = 0;

    function alTeclear(e) {
      const destino = e.target;
      const etiqueta = destino && destino.tagName;
      if (etiqueta === 'INPUT' || etiqueta === 'TEXTAREA' || etiqueta === 'SELECT' || (destino && destino.isContentEditable)) {
        buffer = '';
        return;
      }
      const ahora = Date.now();
      if (ahora - ultimaTecla > 40) buffer = '';
      ultimaTecla = ahora;

      if (e.key === 'Enter') {
        if (buffer.length >= 4) {
          e.preventDefault();
          const codigo = buffer;
          buffer = '';
          avisarEscaneo(true);
          onCodigoRef.current(codigo);
        } else {
          buffer = '';
        }
        return;
      }
      if (e.key && e.key.length === 1) buffer += e.key;
    }

    window.addEventListener('keydown', alTeclear, true);
    return () => window.removeEventListener('keydown', alTeclear, true);
  }, [activo]);
}
