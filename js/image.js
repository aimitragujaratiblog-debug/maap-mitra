// ફોટો ફાઇલને canvas માં લાવવી (મોટો ફોટો નાનો કરીને)
export function fileToCanvas(file, max = 2048) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * s));
      c.height = Math.max(1, Math.round(img.naturalHeight * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = e => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

export async function fileToJpeg(file, max = 640, quality = 0.7) {
  const c = await fileToCanvas(file, max);
  return c.toDataURL('image/jpeg', quality);
}
