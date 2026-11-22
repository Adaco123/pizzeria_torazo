import { useEffect, useRef } from 'react'

/**
 * Llama a `refrescar` cada `cadaMs` mientras la pestaña está visible, y de inmediato al volver a ella.
 * Sirve para que la pantalla vea lo que hicieron otros dispositivos sin recargar la página.
 */
export function useRefresco(refrescar: () => void, cadaMs = 10_000, activo = true): void {
  const ultima = useRef(refrescar)
  useEffect(() => {
    ultima.current = refrescar
  })

  useEffect(() => {
    if (!activo) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') ultima.current()
    }, cadaMs)
    const alVolver = () => {
      if (document.visibilityState === 'visible') ultima.current()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [cadaMs, activo])
}
