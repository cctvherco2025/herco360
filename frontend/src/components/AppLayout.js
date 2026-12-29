import React, { useState, useEffect, useLayoutEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import EsperaCarga from '@/components/EsperaCarga';
import Sidebar from '@/components/Sidebar';
import Header from '@/components/Header';
import PushPrompt from '@/components/PushPrompt';
import VerPersona from '@/components/VerPersona';
import EditarFoto from '@/components/EditarFoto';
import BarraAbajo from '@/components/BarraAbajo';
import MenuPantalla from '@/components/MenuPantalla';
import useAtrasCierra from '@/lib/useAtrasCierra';
import { AnimatePresence } from 'framer-motion';
import { RecorridoProvider } from '@/components/Tour';

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  // «Más» de la barra de abajo: pantalla de menú completa (como Facebook)
  const [menuPantalla, setMenuPantalla] = useState(false);
  useAtrasCierra(menuPantalla, () => setMenuPantalla(false)); // «atrás» solo cierra el menú
  const location = useLocation();
  const tipoNav = useNavigationType();

  // Cada pantalla abre desde arriba (antes heredaba lo bajado en la anterior).
  // Al volver con «atrás» se respeta la posición del navegador.
  useLayoutEffect(() => {
    if (tipoNav !== 'POP') window.scrollTo(0, 0);
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Radix (Popover/Dialog/DropdownMenu) bloquea el <body> con pointer-events:none mientras
  // está abierto. Si el componente se desmonta a mitad de su cierre (p. ej. al navegar
  // justo al tocar un enlace dentro de uno de ellos), ese estilo se queda pegado y toda
  // la página deja de responder a clics. Lo forzamos a limpiar en cada cambio de ruta.
  useEffect(() => {
    document.body.style.pointerEvents = '';
    setMenuPantalla(false);
  }, [location.pathname]);

  return (
    <RecorridoProvider>
    {/* --barra-abajo: alto de la barra de abajo del teléfono (0 en computadora); lo usan los botones y barras fijos de abajo */}
    <div className="min-h-screen bg-background [--barra-abajo:calc(64px+env(safe-area-inset-bottom,0px))] lg:[--barra-abajo:0px]">
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <div className="lg:pl-[296px] transition-[padding] duration-300">
        <Header onMenuClick={() => setMobileOpen(true)} />
        <main className="px-4 sm:px-6 pb-[calc(var(--barra-abajo)+40px)]">
          {/* el Inicio trae su propio esqueleto; las demás pantallas esperan sus datos aquí */}
          {location.pathname === '/' ? <Outlet /> : <EsperaCarga key={location.pathname} clave={location.pathname}><Outlet /></EsperaCarga>}
        </main>
      </div>
      <AnimatePresence>{menuPantalla && <MenuPantalla onCerrar={() => setMenuPantalla(false)} />}</AnimatePresence>
      <BarraAbajo menuAbierto={menuPantalla} onMas={() => setMenuPantalla((v) => !v)} onIr={() => setMenuPantalla(false)} />
      <PushPrompt />
      <VerPersona />
      <EditarFoto />
    </div>
    </RecorridoProvider>
  );
}