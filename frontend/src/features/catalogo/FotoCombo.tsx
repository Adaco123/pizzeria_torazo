import type { ReactNode } from 'react'
import { urlImagenCombo } from '../../apis/combos.ts'
import type { Combo } from '../../apis/combos.ts'
import { Foto } from './Foto.tsx'

interface Props {
  combo: Pick<Combo, 'id' | 'imagen_version'>
  className?: string
  /** Qué mostrar si el combo no tiene foto o no se pudo cargar. Por defecto, nada. */
  vacio?: ReactNode
}

export function FotoCombo({ combo, className, vacio }: Props) {
  return <Foto url={urlImagenCombo(combo)} className={className} vacio={vacio} />
}
