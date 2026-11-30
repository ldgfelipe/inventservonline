'use client';

import Link from 'next/link';

/* Antes este boton hacia login automatico con la cuenta demo publica
   (demo@abarrotes.com / contrasena en el codigo). Esa cuenta se
   desactivo el 2026-11-28 porque cualquiera podia entrar a la empresa
   demo. Ahora lleva al registro gratis de 14 dias, que es la forma
   segura de probar el sistema con datos propios. */
export default function DemoButton() {
  return (
    <Link className="btn btn-demo" href="/registro">
      Probar gratis 14 dias
    </Link>
  );
}
