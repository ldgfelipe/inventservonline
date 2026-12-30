/* Salidas de impresion del escaner.
 *
 * 1) Termica Bluetooth ESC/POS via Web Bluetooth: funciona en
 *    Chrome/Android. iPhone/Safari NO soporta Web Bluetooth, ahi la
 *    salida es el dialogo del sistema (AirPrint) con CSS de ticket.
 * 2) Dialogo del sistema: el componente Ticket.jsx renderiza el
 *    ticket en un area imprimible de 58/80 mm y se llama window.print().
 *
 * Impresora de red por IP: el navegador no puede abrir TCP crudo
 * (puerto 9100), asi que no se simula aqui. Queda como fase 2 con un
 * puente local (programa en la computadora del mostrador que reciba
 * el ticket por HTTPS y lo mande a la impresora de red).
 */

// Servicios BLE comunes en impresoras termicas genericas.
const SERVICIOS_CONOCIDOS = [
  0x18f0, // muchas termicas chinas (servicio de impresion)
  0xffe0, // modulos serie BLE
  '49535343-fe7d-4ae5-8a9e-9fa8d47893', // Microchip/ISSC
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // otra familia generica
];

let dispositivo = null;
let caracteristica = null;

export function bluetoothDisponible() {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

export function impresoraConectada() {
  return !!(dispositivo && dispositivo.gatt && dispositivo.gatt.connected && caracteristica);
}

export function nombreImpresora() {
  return dispositivo ? (dispositivo.name || 'Impresora Bluetooth') : '';
}

async function buscarCaracteristicaEscritura(servidor) {
  const servicios = await servidor.getPrimaryServices();
  for (const servicio of servicios) {
    const caracteristicas = await servicio.getCharacteristics();
    for (const c of caracteristicas) {
      if (c.properties.write || c.properties.writeWithoutResponse) return c;
    }
  }
  return null;
}

/* Empareja una impresora: el navegador muestra el selector del
   sistema. Debe llamarse desde un toque/clic del usuario. */
export async function emparejarImpresora() {
  if (!bluetoothDisponible()) {
    throw new Error('Este navegador no soporta Bluetooth web. En iPhone usa la salida "Dialogo del sistema"; en Android usa Chrome.');
  }
  dispositivo = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: SERVICIOS_CONOCIDOS,
  });
  caracteristica = null;
  await conectar();
  return nombreImpresora();
}

async function conectar() {
  if (!dispositivo) throw new Error('Primero empareja la impresora.');
  if (!dispositivo.gatt.connected) await dispositivo.gatt.connect();
  if (!caracteristica) {
    caracteristica = await buscarCaracteristicaEscritura(dispositivo.gatt);
    if (!caracteristica) {
      throw new Error('La impresora se conecto pero no expone un canal de escritura ESC/POS.');
    }
  }
}

/* Envia bytes ESC/POS en bloques chicos; las termicas BLE pierden
   datos si se manda todo de golpe. */
export async function imprimirBluetooth(bytes) {
  if (!dispositivo) throw new Error('Impresora no emparejada. Ve a Configuracion y empareja la impresora.');
  await conectar();
  const TAMANO_BLOQUE = 100;
  for (let i = 0; i < bytes.length; i += TAMANO_BLOQUE) {
    const bloque = bytes.slice(i, i + TAMANO_BLOQUE);
    if (caracteristica.properties.writeWithoutResponse) {
      await caracteristica.writeValueWithoutResponse(bloque);
    } else {
      await caracteristica.writeValue(bloque);
    }
    // Respiro para el buffer de la impresora.
    await new Promise((r) => setTimeout(r, 12));
  }
}

/* Impresion por dialogo del sistema: el area imprimible ya debe
   estar en el DOM (Ticket.jsx con id ticket-imprimible). */
export function imprimirSistema() {
  window.print();
}
