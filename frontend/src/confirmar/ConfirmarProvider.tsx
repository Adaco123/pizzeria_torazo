import { useEffect, useState, type ReactNode, type SubmitEvent } from 'react'
import { Hoja } from '../features/caja/Hoja.tsx'
import ui from '../features/admin/Ui.module.css'
import styles from './Confirmar.module.css'
import { registrarConfirmacion, type Pregunta } from './confirmar.ts'

export function ConfirmarProvider({ children }: { children: ReactNode }) {
  const [pregunta, setPregunta] = useState<Pregunta | null>(null)
  const [texto, setTexto] = useState('')

  useEffect(() => {
    registrarConfirmacion((nueva) => {
      setTexto('')
      setPregunta((anterior) => {
        // Si ya había una pregunta abierta, se da por no confirmada.
        if (anterior?.tipo === 'texto') anterior.responder(null)
        else anterior?.responder(false)
        return nueva
      })
    })
    return () => registrarConfirmacion(null)
  }, [])

  function responder(acepta: boolean) {
    if (!pregunta) return
    if (pregunta.tipo === 'texto') pregunta.responder(acepta ? texto.trim() : null)
    else pregunta.responder(acepta)
    setPregunta(null)
  }

  if (!pregunta) return <>{children}</>

  const o = pregunta.opciones
  const peligro = o.peligro ?? true
  const pideTexto = pregunta.tipo === 'texto'
  const minimo = pregunta.tipo === 'texto' ? (pregunta.opciones.minimo ?? 1) : 0
  const faltaTexto = pideTexto && texto.trim().length < minimo

  function enviar(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!faltaTexto) responder(true)
  }

  return (
    <>
      {children}
      <Hoja titulo={o.titulo ?? '¿Seguro?'} onCerrar={() => responder(false)}>
        <form onSubmit={enviar}>
          <p className={styles.mensaje}>{o.mensaje}</p>
          {pregunta.tipo === 'texto' && (
            <label className={styles.campo}>
              <span>{pregunta.opciones.etiqueta}</span>
              <textarea
                rows={3}
                maxLength={300}
                autoFocus
                placeholder={pregunta.opciones.ejemplo}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
              {minimo > 1 && faltaTexto && texto.length > 0 && <small>Escribe al menos {minimo} letras.</small>}
            </label>
          )}
          <div className={styles.botones}>
            {/* En una confirmación el foco empieza en «Volver»: Enter sin querer no borra nada. */}
            <button
              className={`${ui.btn} ${ui.secundario}`}
              type="button"
              autoFocus={!pideTexto}
              onClick={() => responder(false)}
            >
              {o.cancelar ?? 'Volver'}
            </button>
            <button
              className={`${ui.btn} ${peligro ? styles.rojo : ui.primario}`}
              type="submit"
              disabled={faltaTexto}
            >
              {o.confirmar ?? 'Confirmar'}
            </button>
          </div>
        </form>
      </Hoja>
    </>
  )
}
