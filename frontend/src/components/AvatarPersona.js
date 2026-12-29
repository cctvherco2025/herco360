import React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { abrirPersona } from '@/lib/persona';

// Avatar que al tocarlo amplía la foto (Ver perfil / Invitar a reunión). Es un
// <span> con papel de botón porque a veces va dentro de una fila que ya es
// botón: tocar la foto amplía, tocar la fila hace lo de siempre.
export default function AvatarPersona({ persona, className = 'h-10 w-10', fallbackClassName, title }) {
  const cara = (
    <><AvatarImage src={persona?.avatar_url} alt="" className="object-cover" /><AvatarFallback className={fallbackClassName}>{persona?.name?.[0]}</AvatarFallback></>
  );
  if (!persona?.id) return <Avatar className={className} title={title}>{cara}</Avatar>;
  const abrir = (e) => { e.preventDefault(); e.stopPropagation(); abrirPersona(persona, { desde: e.currentTarget }); };
  return (
    <Avatar role="button" tabIndex={0} title={title} aria-label={`Ver foto de ${persona.name || 'la persona'}`} data-testid="avatar-persona"
      onClick={abrir} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') abrir(e); }}
      className={`cursor-pointer outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-[#00a5df] ${className}`}>
      {cara}
    </Avatar>
  );
}
