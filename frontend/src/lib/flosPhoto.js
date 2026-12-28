// Comprime una foto tomada/subida (cámaras de celular suelen dar 3-10 MB) antes
// de guardarla en memoria: más rápido para la vista previa, el PDF y la subida.

const MAX_DIM = 1600;
const QUALITY = 0.82;

// `soloBlob`: no arma la copia en texto (dataUrl), que pesa un tercio más y se
// queda en la memoria del teléfono.
export function compressImage(file, { maxDim = MAX_DIM, quality = QUALITY, soloBlob = false } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = soloBlob ? undefined : canvas.toDataURL('image/jpeg', quality);
      canvas.toBlob((blob) => {
        canvas.width = 0; canvas.height = 0; // suelta la memoria de la imagen ya
        if (!blob) { reject(new Error('No se pudo procesar la imagen')); return; }
        resolve({ blob, dataUrl, width, height });
      }, 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('No se pudo leer la imagen')); };
    img.src = objectUrl;
  });
}
