import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, KeyRound } from 'lucide-react';
import { APP_NAME } from '@/components/Logo';
import MarcoAcceso from '@/components/MarcoAcceso';
import { Button } from '@/components/ui/button';

export default function RecuperarPassword() {
  return (
    <MarcoAcceso titulo="Recupera tu acceso" testid="recuperar"
      subtitulo={<>Un administrador restablece tu contraseña y vuelves a <span className="font-semibold text-white">{APP_NAME}</span></>}>
      <div className="flex items-center gap-2">
        <span className="h-10 w-10 grid place-items-center rounded-xl bg-[rgba(0,165,223,0.12)] text-[#00a5df]"><KeyRound className="h-5 w-5" /></span>
        <div>
          <h2 className="font-heading text-2xl font-semibold text-foreground">Recuperar contraseña</h2>
          <p className="text-sm text-muted-foreground">Te la restablece un administrador</p>
        </div>
      </div>

      <div className="mt-7 space-y-3 text-sm text-muted-foreground" data-testid="recover-info">
        <p>Por seguridad, la contraseña ya no se cambia desde aquí.</p>
        <p>
          Pide a un <span className="font-medium text-foreground">administrador</span> de {APP_NAME} que la restablezca
          desde <span className="font-medium text-foreground">Usuarios → Editar</span>. Después podrás cambiarla tú mismo
          en <span className="font-medium text-foreground">Configuración → Perfil</span>.
        </p>
      </div>
      <Button asChild className="mt-6 w-full h-11 bg-[#1e395e] hover:bg-[#162c49] text-white rounded-xl font-medium group">
        <Link to="/login">Volver a iniciar sesión <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link>
      </Button>
    </MarcoAcceso>
  );
}
