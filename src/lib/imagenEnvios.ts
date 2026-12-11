// Compresión de fotos de Mis viajes antes de subirlas: lado mayor 1200 px, JPEG calidad 0,75.
// Una foto de celular de 3 a 5 MB queda en unos 200 a 400 KB, que suben aun con mala señal.
// (Copia propia de Envíos: las de Remitos y Reportes KM no se tocan.)

export const LADO_MAX = 1200;
export const CALIDAD = 0.75;

/** Medidas finales manteniendo la proporción; nunca agranda. */
export function medidas(ancho: number, alto: number, max = LADO_MAX): { ancho: number; alto: number } {
  const escala = Math.min(1, max / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * escala), alto: Math.round(alto * escala) };
}

export function comprimirFoto(file: File, max = LADO_MAX, calidad = CALIDAD): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('El archivo no es una imagen.')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const m = medidas(img.naturalWidth || img.width, img.naturalHeight || img.height, max);
      const canvas = document.createElement('canvas');
      canvas.width = m.ancho; canvas.height = m.alto;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('No se pudo procesar la foto.')); return; }
      ctx.fillStyle = '#FFFFFF';                       // PNG con transparencia: fondo blanco, no negro
      ctx.fillRect(0, 0, m.ancho, m.alto);
      ctx.drawImage(img, 0, 0, m.ancho, m.alto);
      resolve(canvas.toDataURL('image/jpeg', calidad));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la foto. Probá sacarla de nuevo.')); };
    img.src = url;
  });
}
