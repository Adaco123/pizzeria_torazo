const EVENTO = 'torazo:stock-cambiado'

/** Avisa a las pantallas abiertas (menú de caja, mesas) que el stock o la disponibilidad (agotado) cambió y deben releer los productos. */
export function avisarCambioDeStock(): void {
  window.dispatchEvent(new Event(EVENTO))
}

/** Se suscribe a los avisos de cambio de stock. Devuelve la función para dejar de escuchar. */
export function alCambiarElStock(accion: () => void): () => void {
  window.addEventListener(EVENTO, accion)
  return () => window.removeEventListener(EVENTO, accion)
}
