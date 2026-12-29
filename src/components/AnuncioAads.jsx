/* Bloque de anuncios A-ADS (unidad 2467649), visible en todo el sitio,
   tambien para usuarios logueados. Va fijo al final de la pagina, en el
   flujo del contenido, sin flotar sobre la pantalla. */
export default function AnuncioAads() {
  return (
    <div
      id="frame"
      style={{
        width: '100%',
        margin: 'auto',
        position: 'relative',
        zIndex: 99998,
        background: '#ffffff',
        borderTop: '1px solid #e5e7eb',
        padding: '8px 0',
      }}
    >
      <iframe
        data-aa="2467649"
        src="//acceptable.a-ads.com/2467649/?size=Adaptive"
        title="Anuncio"
        style={{
          border: 0,
          padding: 0,
          width: '70%',
          height: 120,
          overflow: 'hidden',
          display: 'block',
          margin: 'auto',
        }}
      />
    </div>
  );
}
