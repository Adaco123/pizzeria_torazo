import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { IMAGEN_ACEPTADA } from '../../apis/imagen.ts'
import { useToast } from '../../toast/toast-context.ts'

/**
 * Estado del campo «Foto» de un formulario del catálogo: una nueva elegida (con su vista previa) o,
 * si ya tenía, la guardada. La foto no se sube hasta apretar «Guardar», junto con el resto de los datos.
 */
export function useCampoFoto(fotoGuardada: string | null) {
  const toast = useToast()
  const entrada = useRef<HTMLInputElement>(null)
  const [nueva, setNueva] = useState<{ archivo: File; vista: string } | null>(null)
  const [quitar, setQuitar] = useState(false)
  const mostrada = quitar ? null : (nueva?.vista ?? fotoGuardada)

  // Libera la vista previa anterior al cambiarla y al cerrar el formulario.
  useEffect(
    () => () => {
      if (nueva) URL.revokeObjectURL(nueva.vista)
    },
    [nueva],
  )

  function elegir(event: ChangeEvent<HTMLInputElement>) {
    const archivo = event.target.files?.[0]
    event.target.value = '' // así se puede volver a elegir el mismo archivo
    if (!archivo) return
    if (!(IMAGEN_ACEPTADA.tipos as readonly string[]).includes(archivo.type)) {
      return toast.error('La foto debe ser JPG, PNG o WEBP')
    }
    if (archivo.size > IMAGEN_ACEPTADA.maxBytes) {
      return toast.error('La foto pesa más de 5 MB. Elige una más liviana')
    }
    setNueva({ archivo, vista: URL.createObjectURL(archivo) })
    setQuitar(false)
  }

  function quitarLaFoto() {
    setNueva(null)
    // Si ya tenía una guardada, se borra del servidor al guardar.
    setQuitar(fotoGuardada !== null)
  }

  return {
    entrada,
    mostrada,
    /** Archivo nuevo por subir al guardar (null si no se eligió ninguno). */
    archivoNuevo: nueva?.archivo ?? null,
    /** Hay que borrar la foto guardada al guardar. */
    quitar,
    elegir,
    quitarLaFoto,
  }
}

export type CampoFotoEstado = ReturnType<typeof useCampoFoto>
