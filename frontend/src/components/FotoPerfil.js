import React from 'react';
import { Camera } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { abrirEditarFoto, tieneFoto } from '@/lib/persona';

// Foto grande con la camarita encima (como WhatsApp): al tocarla salen las
// opciones (cámara, galería, ver, quitar). `propia` cuando es la de uno mismo;
// si no, la cambia quien gestiona usuarios. `onCambio(nuevaUrl)` al terminar.
export default function FotoPerfil({ persona, propia = false, onCambio, className = 'h-20 w-20' }) {
  const etiqueta = tieneFoto(persona?.avatar_url) ? 'Cambiar foto' : 'Poner foto';
  return (
    <button type="button" aria-label={etiqueta} title={etiqueta} data-testid="foto-perfil-cambiar"
      onClick={() => abrirEditarFoto({ persona, propia, onCambio })}
      className="group relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#00a5df] focus-visible:ring-offset-2">
      <Avatar className={`border-2 ${className}`}>
        <AvatarImage src={persona?.avatar_url} alt="" className="object-cover" /><AvatarFallback className="text-xl">{persona?.name?.[0]}</AvatarFallback>
      </Avatar>
      <span className="absolute -bottom-0.5 -right-0.5 grid h-8 w-8 place-items-center rounded-full border-2 border-card bg-[#1e395e] text-white transition-colors group-hover:bg-[#00a5df]">
        <Camera className="h-4 w-4" />
      </span>
    </button>
  );
}
