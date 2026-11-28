/** Lo que acepta el servidor como foto (productos e ingredientes). El navegador también lo revisa, para avisar antes. */
export const IMAGEN_ACEPTADA = {
  tipos: ['image/jpeg', 'image/png', 'image/webp'],
  maxBytes: 5 * 1024 * 1024,
} as const
