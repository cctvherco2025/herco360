import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Logo, APP_NAME } from '@/components/Logo';
import { Arbolito, Nieve, useNavidad } from '@/components/Navidad';

// Marco de las pantallas de entrada (Iniciar sesión, Crear usuario, Recuperar
// contraseña). En el teléfono la franja azul va arriba y el contenido en una
// hoja blanca que sube; en computadora, la franja azul a la izquierda y el
// contenido a la derecha. Lleva el logo de HERCO y, en temporada, la Navidad.
const CONSULTA = '(max-width: 1023px)';

export function useTelefono() {
  const [telefono, setTelefono] = useState(() => window.matchMedia(CONSULTA).matches);
  useEffect(() => {
    const m = window.matchMedia(CONSULTA);
    const cambio = () => setTelefono(m.matches);
    m.addEventListener('change', cambio);
    return () => m.removeEventListener('change', cambio);
  }, []);
  return telefono;
}

export default function MarcoAcceso({ titulo, subtitulo, etiquetas = [], compacto = false, children, testid }) {
  const navidad = useNavidad();
  const telefono = useTelefono();
  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col lg:flex-row bg-[#1e395e]" data-testid={testid}>
      <div className={`relative isolate overflow-hidden px-6 pt-[calc(env(safe-area-inset-top,0px)+28px)] lg:flex lg:w-[52%] lg:flex-col lg:justify-between lg:p-14 ${compacto ? 'pb-10' : 'pb-12'}`}>
        {navidad && <Nieve copos={telefono ? 22 : 40} />}
        <div className="flex items-start justify-between gap-3">
          <Logo size={telefono ? 'md' : 'lg'} />
          {navidad && <Arbolito className={`${compacto ? 'h-[60px] w-[46px]' : 'h-[78px] w-[60px]'} lg:h-[120px] lg:w-[92px] shrink-0 -mt-1`} />}
        </div>
        <div>
          <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
            className={`${compacto ? 'mt-4 text-[26px]' : 'mt-7 text-[30px]'} font-heading lg:text-6xl font-bold leading-tight text-white`}>{titulo}</motion.h1>
          {subtitulo && <p className="mt-1 lg:mt-3 text-sm lg:text-lg text-[#b5d4f4]">{subtitulo}</p>}
          {navidad && (
            <span className={`${compacto ? 'mt-3' : 'mt-4'} lg:mt-6 inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 lg:px-4 lg:py-1.5 text-[13px] lg:text-sm font-medium text-white ring-1 ring-white/20`}>
              <span aria-hidden="true">🎄</span> Felices fiestas · Próspero 2027
            </span>
          )}
          {etiquetas.length > 0 && (
            <div className="mt-8 hidden lg:flex flex-wrap gap-2.5">
              {etiquetas.map((t) => (
                <span key={t} className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white/90 ring-1 ring-white/15">{t}</span>
              ))}
            </div>
          )}
        </div>
        <p className="hidden lg:block text-sm text-white/50">© 2026 HERCO · {APP_NAME}</p>
      </div>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.4, delay: 0.05 }}
        className="relative z-10 -mt-6 flex-1 rounded-t-[28px] bg-background px-6 pt-7 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] lg:mt-0 lg:rounded-t-none lg:rounded-l-[36px] lg:flex lg:items-center lg:justify-center lg:overflow-y-auto lg:p-12">
        <div className="w-full lg:max-w-sm">{children}</div>
      </motion.div>
    </div>
  );
}
