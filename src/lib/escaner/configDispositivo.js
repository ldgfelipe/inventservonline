/* Configuracion del escaner guardada POR DISPOSITIVO (localStorage).
   Lo que es del negocio (estilo de ticket, leyenda, QR, modo IVA)
   vive en la empresa via /api/scan/config; lo que es de este equipo
   (modo de entrada, impresora, papel) vive aqui, porque cada celular
   o computadora del mostrador puede tener hardware distinto. */

const CLAVE = 'inventser_escaner_dispositivo';

export const CONFIG_DISPOSITIVO_DEFECTO = {
  modoEntrada: 'camara', // 'camara' | 'pistola' | 'manual'
  almacenId: '', // '' = sin almacen / principal
  salidaImpresora: 'sistema', // 'bluetooth' | 'sistema'
  anchoPapel: 80, // 58 | 80 (mm)
  copias: 1,
  corteAutomatico: true,
  abrirCajon: false,
  imprimirAutomatico: true,
  impresoraNombre: '', // ultimo nombre emparejado (referencia visual)
};

export function leerConfigDispositivo() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (!guardado || typeof guardado !== 'object') return { ...CONFIG_DISPOSITIVO_DEFECTO };
    return { ...CONFIG_DISPOSITIVO_DEFECTO, ...guardado };
  } catch {
    return { ...CONFIG_DISPOSITIVO_DEFECTO };
  }
}

export function guardarConfigDispositivo(parcial) {
  const actual = { ...leerConfigDispositivo(), ...parcial };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(actual));
  } catch { /* almacenamiento no disponible: la config vive en memoria */ }
  return actual;
}

/* Vibracion y pitido corto al escanear, si el navegador lo permite.
   En iPhone no hay vibracion web; el pitido requiere gesto previo
   del usuario, por eso se crea el contexto al primer uso. */
let contextoAudio = null;
export function avisarEscaneo(ok = true) {
  try {
    if (navigator.vibrate) navigator.vibrate(ok ? 60 : [60, 40, 60]);
  } catch { /* sin vibracion */ }
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!contextoAudio) contextoAudio = new AudioCtx();
    if (contextoAudio.state === 'suspended') contextoAudio.resume();
    const osc = contextoAudio.createOscillator();
    const ganancia = contextoAudio.createGain();
    osc.frequency.value = ok ? 1560 : 320;
    ganancia.gain.setValueAtTime(0.08, contextoAudio.currentTime);
    ganancia.gain.exponentialRampToValueAtTime(0.001, contextoAudio.currentTime + 0.12);
    osc.connect(ganancia).connect(contextoAudio.destination);
    osc.start();
    osc.stop(contextoAudio.currentTime + 0.13);
  } catch { /* sin audio */ }
}
