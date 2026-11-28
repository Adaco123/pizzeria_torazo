import type { ReactNode } from 'react'
import { urlImagenProducto } from '../../apis/productos.ts'
import type { Producto } from '../../apis/productos.ts'
import { Foto } from './Foto.tsx'

interface Props {
  producto: Pick<Producto, 'id' | 'imagen_version'>
  className?: string
  /** Qué mostrar si el producto no tiene foto o no se pudo cargar. Por defecto, nada. */
  vacio?: ReactNode
}

export function FotoProducto({ producto, className, vacio }: Props) {
  return <Foto url={urlImagenProducto(producto)} className={className} vacio={vacio} />
}
