/** Lo que se puede personalizar de una confirmación. Con solo un texto basta. */
export interface OpcionesConfirmar {
  mensaje: string
  /** Título de la ventana. Por defecto «¿Seguro?». */
  titulo?: string
  /** Texto del botón que confirma. Por defecto «Confirmar». */
  confirmar?: string
  /** Texto del botón que se arrepiente. Por defecto «Volver». */
  cancelar?: string
  /** Botón rojo (por defecto sí: casi todo lo que se confirma borra o anula algo). */
  peligro?: boolean
}

/** Pregunta que se responde escribiendo (por ejemplo, el motivo de una cancelación). */
export interface OpcionesPedirTexto extends OpcionesConfirmar {
  /** Nombre del campo, sobre la caja de texto. */
  etiqueta: string
  /** Mínimo de letras (sin contar espacios de los lados). Por defecto 1. */
  minimo?: number
  /** Texto gris de ejemplo dentro de la caja. */
  ejemplo?: string
}

/** Lo que el proveedor recibe: una confirmación (responde true/false) o una pregunta de texto (texto o null). */
export type Pregunta =
  | { tipo: 'confirmar'; opciones: OpcionesConfirmar; responder: (acepta: boolean) => void }
  | { tipo: 'texto'; opciones: OpcionesPedirTexto; responder: (texto: string | null) => void }

type Manejador = (pregunta: Pregunta) => void

let manejador: Manejador | null = null

/** Lo llama `<ConfirmarProvider>` al montarse; no hace falta usarlo en otro lado. */
export function registrarConfirmacion(m: Manejador | null): void {
  manejador = m
}

/**
 * Pregunta «¿seguro?» en una ventana de la propia app y devuelve true si la persona confirma.
 * Reemplaza a `window.confirm`: `if (!(await confirmar('¿Borrar la mesa 3?'))) return`.
 */
export function confirmar(opciones: string | OpcionesConfirmar): Promise<boolean> {
  const o = typeof opciones === 'string' ? { mensaje: opciones } : opciones
  // Sin proveedor (pruebas o una pantalla suelta) se usa el cuadro del navegador.
  if (!manejador) return Promise.resolve(window.confirm(o.mensaje))
  const abrir = manejador
  return new Promise((resolver) => abrir({ tipo: 'confirmar', opciones: o, responder: resolver }))
}

/**
 * Pide un texto en una ventana (reemplaza a `window.prompt`). Devuelve el texto ya sin espacios de los
 * lados, o null si la persona se arrepiente.
 */
export function pedirTexto(opciones: OpcionesPedirTexto): Promise<string | null> {
  if (!manejador) {
    const escrito = window.prompt(opciones.mensaje)
    return Promise.resolve(escrito === null ? null : escrito.trim())
  }
  const abrir = manejador
  return new Promise((resolver) => abrir({ tipo: 'texto', opciones, responder: resolver }))
}
