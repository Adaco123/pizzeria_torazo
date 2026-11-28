import { useState, type ReactNode } from 'react'

interface Props {
  /** URL de la foto; null si no tiene. */
  url: string | null
  className?: string
  /** Qué mostrar si no hay foto o no se pudo cargar. Por defecto, nada. */
  vacio?: ReactNode
}

/** Foto decorativa (el nombre siempre va al lado), por eso no lleva `alt`. */
export function Foto({ url, className, vacio = null }: Props) {
  // Si la carga falla (sin red, foto borrada), se recuerda para esa URL y se muestra `vacio`.
  const [fallida, setFallida] = useState<string | null>(null)

  if (url === null || fallida === url) return <>{vacio}</>
  return (
    <img
      className={className}
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFallida(url)}
    />
  )
}
