import React, { useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';

// ¿Tiene foto propia? Sin foto el avatar es el de las iniciales (ui-avatars).
export const tieneFoto = (url) => !!url && !url.includes('ui-avatars.com');

// Recorta al cuadrado del centro y la deja de 512 px en JPG: así pesa poco
// (~50 KB) y se ve igual de bien en el círculo.
function prepararFoto(file, lado = 512) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const m = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = lado; canvas.height = lado;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, lado, lado); // PNG con fondo transparente
      ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, lado, lado);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la foto'))), 'image/jpeg', 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la foto')); };
    img.src = url;
  });
}

// Prepara y sube la foto elegida; devuelve el enlace nuevo. Sin `usuarioId`
// es la propia. Lanza un Error con el mensaje para mostrar.
export async function subirFotoPerfil(file, usuarioId) {
  if (!file?.type?.startsWith('image/')) throw new Error('Elige una foto');
  try {
    const blob = await prepararFoto(file);
    const fd = new FormData();
    fd.append('foto', blob, 'perfil.jpg');
    const { data } = await api.post('/avatar', fd, { params: usuarioId ? { usuario: usuarioId } : undefined });
    return data.avatar_url;
  } catch (err) {
    throw new Error(err?.response?.data?.detail || err.message || 'No se pudo subir la foto');
  }
}

// Botones «Cambiar foto» y «Quitar». `usuarioId` solo cuando un admin cambia
// la de otra persona; sin él es la propia. `onCambio(nuevaUrl)` al terminar.
export default function FotoPerfil({ avatarUrl, usuarioId, onCambio, className = '' }) {
  const input = useRef(null);
  const [ocupado, setOcupado] = useState(null); // 'subir' | 'quitar'
  const params = usuarioId ? { usuario: usuarioId } : undefined;

  const elegir = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setOcupado('subir');
    try {
      onCambio?.(await subirFotoPerfil(file, usuarioId));
      toast.success('Foto de perfil actualizada');
    } catch (err) {
      toast.error(err.message);
    } finally { setOcupado(null); }
  };

  const quitar = async () => {
    setOcupado('quitar');
    try {
      const { data } = await api.delete('/avatar', { params });
      onCambio?.(data.avatar_url);
      toast.success('Foto quitada');
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'No se pudo quitar la foto');
    } finally { setOcupado(null); }
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="sr-only" onChange={elegir} data-testid="foto-perfil-input" />
      <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl" disabled={!!ocupado}
        onClick={() => input.current?.click()} data-testid="foto-perfil-cambiar">
        {ocupado === 'subir' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Camera className="mr-1.5 h-4 w-4 text-[#00a5df]" />}
        {tieneFoto(avatarUrl) ? 'Cambiar foto' : 'Poner foto'}
      </Button>
      {tieneFoto(avatarUrl) && (
        <Button type="button" variant="ghost" size="sm" className="h-9 rounded-xl text-muted-foreground hover:text-[#dc2626]" disabled={!!ocupado}
          onClick={quitar} data-testid="foto-perfil-quitar">
          {ocupado === 'quitar' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />} Quitar
        </Button>
      )}
    </div>
  );
}
