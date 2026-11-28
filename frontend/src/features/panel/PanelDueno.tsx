import { Banknote, Clock, Receipt, ShoppingBag, TrendingDown, TrendingUp, Trophy, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { reportesApi } from '../../apis/reportes.ts'
import type { PanelDueno as Panel } from '../../apis/reportes.ts'
import { esAbort, formatearMonto, mensajeDeError } from '../../utils/formato.ts'
import { Cabeza, Vacio } from '../admin/ui.tsx'
import { FotoProducto } from '../catalogo/FotoProducto.tsx'
import catalogo from '../catalogo/Catalogo.module.css'
import { etiquetaDia } from '../reportes/fechas.ts'
import styles from './Panel.module.css'

/** «+12 % que ayer», «−5 % que ayer» o, si ayer no hubo ventas, nada que comparar. */
function Cambio({ hoy, ayer, texto = 'que ayer' }: { hoy: number; ayer: number; texto?: string }) {
  if (ayer === 0) return <span className={styles.cambio}>{hoy === 0 ? 'Sin ventas aún' : 'Ayer no hubo ventas'}</span>
  const porcentaje = Math.round(((hoy - ayer) / ayer) * 100)
  const Icono = porcentaje >= 0 ? TrendingUp : TrendingDown
  return (
    <span className={`${styles.cambio} ${porcentaje >= 0 ? styles.sube : styles.baja}`}>
      <Icono size={15} aria-hidden="true" />
      {porcentaje >= 0 ? '+' : '−'}
      {Math.abs(porcentaje)} % {texto}
    </span>
  )
}

function Ficha({ titulo, valor, pie, principal }: { titulo: string; valor: string; pie: React.ReactNode; principal?: boolean }) {
  return (
    <div className={`${styles.ficha} ${principal ? styles.principal : ''}`}>
      <dt>{titulo}</dt>
      <dd>{valor}</dd>
      {pie}
    </div>
  )
}

const hora = (h: number) => `${String(h).padStart(2, '0')}:00`

export function PanelDueno() {
  const [panel, setPanel] = useState<Panel | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    reportesApi
      .panel({ signal: controller.signal })
      .then((datos) => {
        setPanel(datos)
        setError(null)
      })
      .catch((e: unknown) => {
        if (!esAbort(e)) setError(mensajeDeError(e))
      })
    return () => controller.abort()
  }, [])

  if (error) {
    return (
      <p className={catalogo.error} role="alert">
        {error}
      </p>
    )
  }
  if (!panel) return <p className={catalogo.muted}>Cargando el panel…</p>

  const { hoy, ayer } = panel
  const maxCantidad = Math.max(1, ...panel.top_productos.map((p) => p.cantidad))
  const maxHora = Math.max(1, ...panel.por_hora.map((h) => h.pedidos))
  const horaPico = panel.por_hora.reduce((mejor, h) => (h.pedidos > mejor.pedidos ? h : mejor), panel.por_hora[0])
  const maxDia = Math.max(1, ...panel.semana.por_dia.map((d) => d.total))

  return (
    <div className={catalogo.page}>
      <section className={catalogo.card}>
        <Cabeza icono={Banknote} titulo="Hoy" />
        <dl className={styles.fichas}>
          <Ficha principal titulo="Vendido hoy" valor={formatearMonto(hoy.total)} pie={<Cambio hoy={hoy.total} ayer={ayer.total} />} />
          <Ficha titulo="Pedidos" valor={String(hoy.pedidos)} pie={<Cambio hoy={hoy.pedidos} ayer={ayer.pedidos} />} />
          <Ficha
            titulo="Ticket promedio"
            valor={formatearMonto(hoy.ticket_promedio)}
            pie={<Cambio hoy={hoy.ticket_promedio} ayer={ayer.ticket_promedio} />}
          />
          <Ficha
            titulo="Últimos 7 días"
            valor={formatearMonto(panel.semana.total)}
            pie={<span className={styles.cambio}>{panel.semana.pedidos} pedidos</span>}
          />
        </dl>
      </section>

      <div className={styles.dosColumnas}>
        <section className={catalogo.card}>
          <Cabeza icono={Trophy} titulo="Lo más vendido" />
          <p className={catalogo.muted}>Pizzas y productos de los últimos 7 días, por cantidad.</p>
          {panel.top_productos.length === 0 ? (
            <Vacio icono={ShoppingBag} titulo="Todavía no hay ventas esta semana." />
          ) : (
            <ol className={styles.ranking}>
              {panel.top_productos.map((p, i) => (
                <li key={p.producto_id ?? p.producto} className={styles.puesto}>
                  <span className={styles.numero}>{i + 1}</span>
                  {p.producto_id !== null ? (
                    <FotoProducto
                      producto={{ id: p.producto_id, imagen_version: p.imagen_version }}
                      className={styles.foto}
                      vacio={<span className={styles.fotoVacia} aria-hidden="true" />}
                    />
                  ) : (
                    <span className={styles.fotoVacia} aria-hidden="true" />
                  )}
                  <div className={styles.datos}>
                    <div className={styles.nombre}>{p.producto}</div>
                    <div className={styles.cifras}>
                      {p.cantidad} vendidas · {formatearMonto(p.total)}
                    </div>
                    <div className={styles.tira}>
                      <i style={{ width: `${(p.cantidad / maxCantidad) * 100}%` }} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className={catalogo.card}>
          <Cabeza icono={Clock} titulo="Horas con más ventas" />
          <p className={catalogo.muted}>Pedidos por hora, sumando los últimos {panel.dias_horas} días.</p>
          {horaPico.pedidos === 0 ? (
            <Vacio icono={Clock} titulo="Aún no hay suficientes ventas." />
          ) : (
            <>
              <p className={styles.resaltado}>
                Hora pico: <b>{hora(horaPico.hora)} a {hora(horaPico.hora + 1)}</b> ({horaPico.pedidos} pedidos)
              </p>
              <div className={styles.columnas} role="img" aria-label={`Pedidos por hora; la hora pico es ${hora(horaPico.hora)}`}>
                {panel.por_hora.map((h) => (
                  <div
                    key={h.hora}
                    className={`${styles.columna} ${h.hora === horaPico.hora ? styles.pico : h.pedidos > 0 ? styles.flojo : ''}`}
                    title={`${hora(h.hora)}: ${h.pedidos} pedidos`}
                  >
                    <i style={{ height: `${(h.pedidos / maxHora) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className={styles.ejeX} aria-hidden="true">
                {panel.por_hora.map((h) => (
                  <span key={h.hora}>{h.hora % 6 === 0 ? h.hora : ''}</span>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <div className={styles.dosColumnas}>
        <section className={catalogo.card}>
          <Cabeza icono={Receipt} titulo="Últimos 7 días" />
          <div className={styles.columnas} role="img" aria-label="Ventas de cada uno de los últimos 7 días">
            {panel.semana.por_dia.map((d) => (
              <div key={d.fecha} className={`${styles.columna} ${d.fecha === panel.fecha ? styles.hoy : ''}`} title={`${etiquetaDia(d.fecha)}: ${formatearMonto(d.total)}`}>
                <i style={{ height: `${(d.total / maxDia) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className={styles.ejeX} aria-hidden="true">
            {panel.semana.por_dia.map((d) => (
              <span key={d.fecha}>{etiquetaDia(d.fecha).split(' ')[0].replace(',', '')}</span>
            ))}
          </div>
        </section>

        <section className={catalogo.card}>
          <Cabeza icono={Wallet} titulo="Cobros de hoy" />
          {panel.metodos_hoy.length === 0 ? (
            <Vacio icono={Wallet} titulo="Aún no hay cobros hoy." />
          ) : (
            <ul className={styles.cobros}>
              {panel.metodos_hoy.map((m) => (
                <li key={m.metodo}>
                  <span>{m.metodo}</span>
                  <span>{formatearMonto(m.total)}</span>
                </li>
              ))}
            </ul>
          )}
          {(panel.devuelto_hoy > 0 || panel.gastos_hoy > 0) && (
            <p className={catalogo.muted}>
              Hoy también: devuelto {formatearMonto(panel.devuelto_hoy)} · gastos de caja {formatearMonto(panel.gastos_hoy)}.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
