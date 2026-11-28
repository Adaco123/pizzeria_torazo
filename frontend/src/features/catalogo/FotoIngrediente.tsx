import type { ReactNode } from 'react'
import { urlImagenIngrediente } from '../../apis/ingredientes.ts'
import type { Ingrediente } from '../../apis/ingredientes.ts'
import { Foto } from './Foto.tsx'

interface Props {
  ingrediente: Pick<Ingrediente, 'id' | 'imagen_version'>
  className?: string
  /** Qué mostrar si el ingrediente no tiene foto o no se pudo cargar. Por defecto, nada. */
  vacio?: ReactNode
}

export function FotoIngrediente({ ingrediente, className, vacio }: Props) {
  return <Foto url={urlImagenIngrediente(ingrediente)} className={className} vacio={vacio} />
}
