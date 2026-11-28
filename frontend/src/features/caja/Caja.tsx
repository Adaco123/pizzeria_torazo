import { ClipboardList } from 'lucide-react'
import { useEffect, useState } from 'react'
import { pedidosApi } from '../../apis/pedidos.ts'
import { repartidoresApi } from '../../apis/repartidores.ts'
import type { Cliente } from '../../apis/clientes.ts'
import type { Pedido } from '../../apis/pedidos.ts'
import type { CobroResultado, PagoCobro } from '../../apis/pedidos.ts'
import type { Repartidor } from '../../apis/repartidores.ts'
import { useToast } from '../../toast/toast-context.ts'
import { TIPO_ENTREGA_ID, type TipoEntregaNombre } from '../pedidos/estados.ts'
import base from '../pedidos/Pedidos.module.css'
import type { Catalogo } from '../pedidos/useCatalogo.ts'
import { avisarCambioDeStock } from '../pedidos/avisoStock.ts'
import { useCatalogo } from '../pedidos/useCatalogo.ts'
import { FichaConfirmada } from './FichaConfirmada.tsx'
import { MenuCaja } from './menu/MenuCaja.tsx'
import { RielPedidos } from './riel/RielPedidos.tsx'
import { estadoDe } from '../pedidos/estados.ts'
import { Hoja } from './Hoja.tsx'
import { PanelCobro } from './PanelCobro.tsx'
import { TicketCaja } from './TicketCaja.tsx'
import { esMostrador, useCaja, type CajaApi } from './useCaja.ts'
import { formatearMonto, parseMonto } from '../../utils/formato.ts'
import styles from './Caja.module.css'
import { confirmar } from '../../confirmar/confirmar.ts'

interface Props {
  usuarioId: number
  turnoId: number
  esAdmin?: boolean
  /** Pedidos del turno (los muestra el riel de la izquierda). */
  pedidos?: Pedido[]
  /** Se llama cuando cambia algo que otras pantallas muestran (cobrar, descartar). */
  onCambio: () => void
}

interface EnCursoProps {
  estado: NonNullable<CajaApi['estado']>
  caja: CajaApi
  catalogo: Catalogo | null
  errorCatalogo: string | null
  onCobrado: (resultado: CobroResultado) => void
  onCambio: () => void
  usuarioId: number
  esAdmin: boolean
  pedidos: Pedido[]
}

const CLAVE_ULTIMO_ENVIO = 'pizzeria.ultimoEnvio'

/** El último costo de envío que escribió el cajero: se ofrece como sugerencia (editable). */
function ultimoEnvio(): string {
  try {
    return localStorage.getItem(CLAVE_ULTIMO_ENVIO) ?? ''
  } catch {
    return ''
  }
}

function recordarEnvio(costo: number): void {
  try {
    if (costo > 0) localStorage.setItem(CLAVE_ULTIMO_ENVIO, String(costo))
  } catch {
    // Sin almacenamiento disponible: simplemente no se recuerda.
  }
}

/** Un cliente sirve para domicilio si se le puede llamar. */
function tieneTelefono(cliente: Cliente): boolean {
  const telefono = cliente.telefono.trim()
  return !esMostrador(cliente) && telefono !== '' && telefono !== '0'
}

function PedidoEnCurso({ estado, caja, catalogo, errorCatalogo, onCobrado, onCambio, usuarioId, esAdmin, pedidos }: EnCursoProps) {
  const toast = useToast()
  const { borrador, clientes, mostrador, metodos, proximaFicha } = estado

  const [tipo, setTipo] = useState<TipoEntregaNombre>(
    borrador.tipo_entrega?.nombre === 'Domicilio' ? 'Domicilio' : 'Local',
  )
  const [direccion, setDireccion] = useState(borrador.direccion_entrega ?? '')
  const [costoEnvio, setCostoEnvio] = useState(borrador.costo_envio > 0 ? String(borrador.costo_envio) : '')
  const [repartidorId, setRepartidorId] = useState<number | null>(borrador.repartidor_id)
  const [repartidores, setRepartidores] = useState<Repartidor[]>([])
  const [cobrando, setCobrando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  /** Celular: el carrito es un cajón que se abre desde la barra de abajo. */
  const [cajonAbierto, setCajonAbierto] = useState(false)
  /** Tablet y celular: el riel de pedidos es un cajón por la izquierda. */
  const [rielAbierto, setRielAbierto] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    repartidoresApi
      .listar(false, { signal: controller.signal })
      .then(setRepartidores)
      .catch(() => {
        // Sin la lista el cajero igual puede cobrar: el repartidor es opcional.
      })
    return () => controller.abort()
  }, [])

  const cliente = clientes.find((c) => c.id === borrador.cliente_id) ?? null
  const unidades = borrador.detalles.reduce((suma, d) => suma + d.cantidad, 0)
  // El envío se guarda al cobrar; mientras tanto el total se muestra con lo escrito en pantalla.
  const envioMostrado = tipo === 'Domicilio' ? (parseMonto(costoEnvio) ?? 0) : 0
  const totalMostrado =
    borrador.detalles.reduce((suma, d) => suma + d.subtotal, 0) - borrador.descuento + envioMostrado

  /** La dirección del cliente se ofrece sola en domicilio, si todavía no escribieron una. */
  function sugerirDireccion(deCliente: Cliente | null, paraTipo: TipoEntregaNombre) {
    if (paraTipo !== 'Domicilio' || direccion.trim() !== '' || !deCliente) return
    const guardada = deCliente.direccion.trim()
    if (guardada !== '' && guardada !== '-') setDireccion(guardada)
  }

  function elegirTipo(siguiente: TipoEntregaNombre) {
    setTipo(siguiente)
    sugerirDireccion(cliente, siguiente)
    if (siguiente === 'Domicilio' && costoEnvio.trim() === '') setCostoEnvio(ultimoEnvio())
  }

  async function elegirCliente(elegido: Cliente) {
    try {
      caja.actualizarBorrador(await pedidosApi.actualizar(borrador.id, { cliente_id: elegido.id }))
      sugerirDireccion(elegido, tipo)
    } catch (e) {
      toast.error(e)
    }
  }

  async function refrescar() {
    try {
      await caja.refrescar()
    } catch (e) {
      toast.error(e)
    }
  }

  async function quitarDetalle(detalleId: number) {
    try {
      caja.actualizarBorrador(await pedidosApi.quitarDetalle(borrador.id, detalleId))
    } catch (e) {
      toast.error(e)
      await refrescar()
    }
  }

  async function quitarExtra(detalleId: number, extraId: number) {
    try {
      await pedidosApi.quitarExtra(borrador.id, detalleId, extraId)
    } catch (e) {
      toast.error(e)
    }
    await refrescar()
  }

  async function descartar() {
    if (!await confirmar({ mensaje: '¿Descartar este pedido? Se borran todos sus productos.', titulo: 'Descartar pedido', confirmar: 'Descartar' })) return
    setOcupado(true)
    try {
      await pedidosApi.eliminar(borrador.id)
      toast.exito('Pedido descartado')
      onCambio()
      caja.recargar()
    } catch (e) {
      toast.error(e)
      setOcupado(false)
    }
  }

  async function iniciarCobro() {
    if (borrador.detalles.length === 0) return toast.error('Agrega productos al pedido antes de cobrar')
    let envio = 0
    if (tipo === 'Domicilio') {
      if (direccion.trim() === '') return toast.error('Escribe la dirección de entrega')
      if (!cliente || !tieneTelefono(cliente)) {
        return toast.error('Para un domicilio elige un cliente con teléfono')
      }
      const escrito = parseMonto(costoEnvio)
      if (costoEnvio.trim() !== '' && escrito === null) {
        return toast.error('El costo de envío no es un número válido')
      }
      envio = escrito ?? 0
    }

    // El servidor cobra lo que tiene guardado: se guarda la entrega y el envío antes de mostrar el total.
    setOcupado(true)
    try {
      const guardado = await pedidosApi.actualizar(borrador.id, {
        tipo_entrega_id: TIPO_ENTREGA_ID[tipo],
        direccion_entrega: tipo === 'Domicilio' ? direccion.trim() : null,
        ...(tipo === 'Domicilio' ? { costo_envio: envio, repartidor_id: repartidorId } : {}),
      })
      caja.actualizarBorrador(guardado)
      recordarEnvio(envio)
      setCobrando(true)
      setCajonAbierto(false)
    } catch (e) {
      toast.error(e)
      await refrescar()
    } finally {
      setOcupado(false)
    }
  }

  async function confirmarCobro(pagos: PagoCobro[], minutosEspera?: number) {
    setOcupado(true)
    try {
      // El cobro no recibe la entrega: se guarda antes, solo si cambió.
      const entregaActual: string = borrador.tipo_entrega?.nombre ?? 'Local'
      const direccionLimpia = direccion.trim()
      const cambioEntrega =
        tipo !== entregaActual ||
        (tipo === 'Domicilio' && direccionLimpia !== (borrador.direccion_entrega ?? ''))
      if (cambioEntrega) {
        await pedidosApi.actualizar(borrador.id, {
          tipo_entrega_id: TIPO_ENTREGA_ID[tipo],
          direccion_entrega: tipo === 'Domicilio' ? direccionLimpia : null,
        })
      }
      onCobrado(await pedidosApi.cobrar(borrador.id, { pagos, minutos_espera: minutosEspera }))
    } catch (e) {
      toast.error(e)
      // Puede haber cambiado algo en el servidor (stock, turno cerrado): se vuelve a leer el pedido.
      await refrescar()
      setOcupado(false)
    }
  }

  return (
    <>
      <div className={styles.layout}>
        <RielPedidos
          pedidos={pedidos}
          clientes={clientes}
          combos={catalogo?.combos ?? []}
          usuarioId={usuarioId}
          esAdmin={esAdmin}
          abierto={rielAbierto}
          onCerrar={() => setRielAbierto(false)}
          onCambio={onCambio}
        />

        <div className={styles.menu}>
          <button type="button" className={styles.abrirRiel} onClick={() => setRielAbierto(true)}>
            <ClipboardList size={18} aria-hidden="true" />
            Pedidos
            {pedidos.some((p) => estadoDe(p) === 'listo') && <i>{pedidos.filter((p) => estadoDe(p) === 'listo').length}</i>}
          </button>
          {catalogo && (
            <MenuCaja pedidoId={borrador.id} catalogo={catalogo} enPedido={borrador.detalles} onAgregado={refrescar} />
          )}
          {!catalogo && !errorCatalogo && <p className={base.muted}>Cargando el menú…</p>}
          {errorCatalogo && (
            <p className={base.error} role="alert">
              No se pudo cargar el menú: {errorCatalogo}
            </p>
          )}
        </div>

        <TicketCaja
          pedido={borrador}
          combos={catalogo?.combos ?? []}
          clientes={clientes}
          cliente={cliente}
          mostrador={mostrador}
          tipo={tipo}
          direccion={direccion}
          costoEnvio={costoEnvio}
          repartidorId={repartidorId}
          repartidores={repartidores}
          totalMostrado={totalMostrado}
          envioMostrado={envioMostrado}
          proximaFicha={proximaFicha}
          ocupado={ocupado}
          abierto={cajonAbierto}
          onCerrarCajon={() => setCajonAbierto(false)}
          onTipo={elegirTipo}
          onDireccion={setDireccion}
          onCostoEnvio={setCostoEnvio}
          onRepartidor={setRepartidorId}
          onRepetido={refrescar}
          onPedidoCambiado={caja.actualizarBorrador}
          onElegirCliente={elegirCliente}
          onClienteCreado={caja.agregarCliente}
          onQuitarDetalle={quitarDetalle}
          onQuitarExtra={quitarExtra}
          onCobrar={iniciarCobro}
          onDescartar={descartar}
        />
      </div>

      {cajonAbierto && <div className={styles.cortina} onClick={() => setCajonAbierto(false)} aria-hidden="true" />}

      <div className={styles.barraMovil}>
        <button type="button" className={styles.resumenMovil} onClick={() => setCajonAbierto(true)}>
          <small>{unidades === 0 ? 'Sin productos' : `${unidades} ${unidades === 1 ? 'producto' : 'productos'}`}</small>
          <b>{formatearMonto(totalMostrado)}</b>
        </button>
        <button className={styles.cobrarMovil} type="button" disabled={ocupado || unidades === 0} onClick={iniciarCobro}>
          Cobrar
        </button>
      </div>

      {cobrando && (
        <Hoja titulo="Cobrar" onCerrar={() => !ocupado && setCobrando(false)}>
          <PanelCobro
            enVentana
            total={borrador.total}
            metodos={metodos}
            ocupado={ocupado}
            tipo={tipo}
            onConfirmar={confirmarCobro}
            onVolver={() => setCobrando(false)}
          />
        </Hoja>
      )}
    </>
  )
}

export function Caja({ usuarioId, turnoId, esAdmin = false, pedidos = [], onCambio }: Props) {
  const caja = useCaja(usuarioId, turnoId)
  const { catalogo, error: errorCatalogo } = useCatalogo()
  const [cobrado, setCobrado] = useState<CobroResultado | null>(null)

  // Al cobrar, la caja de atrás ya queda lista con un pedido nuevo y la ficha se muestra encima.
  const ficha = cobrado && (
    <Hoja titulo="Pedido cobrado" cerrarAlTocarFuera={false} onCerrar={() => setCobrado(null)}>
      <FichaConfirmada resultado={cobrado} onNuevo={() => setCobrado(null)} />
    </Hoja>
  )

  if (caja.error) {
    return (
      <div className={base.errorRow}>
        <p className={base.error} role="alert">
          {caja.error}
        </p>
        <button className={base.secondary} type="button" onClick={caja.recargar}>
          Reintentar
        </button>
      </div>
    )
  }

  if (!caja.estado) {
    return (
      <>
        <p className={base.muted}>Preparando la caja…</p>
        {ficha}
      </>
    )
  }

  return (
    <>
      <PedidoEnCurso
        key={caja.estado.borrador.id}
        estado={caja.estado}
        caja={caja}
        catalogo={catalogo}
        errorCatalogo={errorCatalogo}
        usuarioId={usuarioId}
        esAdmin={esAdmin}
        pedidos={pedidos}
        onCobrado={(resultado) => {
          setCobrado(resultado)
          caja.recargar()
          avisarCambioDeStock()
          onCambio()
        }}
        onCambio={onCambio}
      />
      {ficha}
    </>
  )
}
