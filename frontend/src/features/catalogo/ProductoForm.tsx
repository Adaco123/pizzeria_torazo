import { useState, type SubmitEvent } from 'react'
import { productosApi, urlImagenProducto } from '../../apis/productos.ts'
import type { Categoria } from '../../apis/categorias.ts'
import type { Producto } from '../../apis/productos.ts'
import { useToast } from '../../toast/toast-context.ts'
import { esCategoriaPizzas } from '../pedidos/categorias.ts'
import { mensajeDeError, parseMonto } from '../../utils/formato.ts'
import { useAccion } from './useAccion.ts'
import { CampoFoto } from './CampoFoto.tsx'
import { useCampoFoto } from './useCampoFoto.ts'
import ui from '../admin/Ui.module.css'
import styles from './Catalogo.module.css'

interface Props {
  categorias: Categoria[]
  /** Si se pasa, el formulario edita ese producto; si no, crea uno nuevo. */
  inicial?: Producto
  onGuardado: () => void
  onCancelar: () => void
}

export function ProductoForm({ categorias, inicial, onGuardado, onCancelar }: Props) {
  const toast = useToast()
  const { ocupado, ejecutar } = useAccion(onGuardado)
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(inicial?.descripcion ?? '')
  const [precio, setPrecio] = useState(inicial ? String(inicial.precio_base) : '')
  const [categoriaId, setCategoriaId] = useState<number | null>(
    inicial?.categoria_id ?? categorias[0]?.id ?? null,
  )
  const [activo, setActivo] = useState(inicial?.activo ?? true)

  const foto = useCampoFoto(inicial ? urlImagenProducto(inicial) : null)

  // La foto se sincroniza después de guardar el producto. Si falla, el producto ya quedó guardado:
  // se devuelve el motivo (en vez de lanzarlo) para no dejar el formulario abierto y que un segundo
  // «Guardar» cree un producto repetido.
  async function sincronizarFoto(productoId: number): Promise<string | null> {
    try {
      if (foto.archivoNuevo) await productosApi.subirImagen(productoId, foto.archivoNuevo)
      else if (foto.quitar) await productosApi.quitarImagen(productoId)
      return null
    } catch (e) {
      return mensajeDeError(e)
    }
  }

  // Las pizzas se cobran por tamaño: su precio base no se pide.
  const categoria = categorias.find((c) => c.id === categoriaId)
  const esPizza = categoria !== undefined && esCategoriaPizzas(categoria)

  async function guardar(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const limpio = nombre.trim()
    const precioBase = esPizza ? (precio.trim() === '' ? 0 : parseMonto(precio)) : parseMonto(precio)

    if (!limpio) return toast.error('Escribe el nombre del producto')
    if (precioBase === null) return toast.error('El precio base debe ser un monto válido (0 o mayor)')
    if (categoriaId === null) return toast.error('Elige una categoría')

    const datos = {
      nombre: limpio,
      descripcion: descripcion.trim() || null,
      precio_base: precioBase,
      activo,
      categoria_id: categoriaId,
    }
    const resultado = await ejecutar(async () => {
      const producto = inicial
        ? await productosApi.actualizar(inicial.id, datos)
        : await productosApi.crear(datos)
      return { avisoFoto: await sincronizarFoto(producto.id) }
    }, inicial ? 'Producto actualizado' : `Producto «${limpio}» creado`)

    if (resultado?.valor.avisoFoto) {
      toast.error(`El producto se guardó, pero la foto no se pudo subir: ${resultado.valor.avisoFoto}. Vuelve a intentarlo editando el producto.`)
    }
  }

  return (
    <section className={styles.card}>
      <h2>{inicial ? `Editar «${inicial.nombre}»` : 'Nuevo producto'}</h2>
      <form className={styles.form} onSubmit={guardar}>
        <label className={`${styles.field} ${styles.grow}`}>
          <span>Nombre</span>
          <input value={nombre} maxLength={100} onChange={(e) => setNombre(e.target.value)} />
        </label>

        <label className={styles.field}>
          <span>Categoría</span>
          <select value={categoriaId ?? ''} onChange={(e) => setCategoriaId(Number(e.target.value))}>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span>{esPizza ? 'Precio base (Bs, opcional)' : 'Precio base (Bs)'}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={precio}
            placeholder={esPizza ? '0.00' : undefined}
            onChange={(e) => setPrecio(e.target.value)}
          />
        </label>

        <label className={`${styles.field} ${styles.grow}`}>
          <span>Descripción (opcional)</span>
          <input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
        </label>

        <CampoFoto campo={foto} nombre={nombre.trim() || 'el producto'} />

        <label className={styles.check}>
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
          Activo
        </label>

        <button className={`${ui.btn} ${ui.primario}`} type="submit" disabled={ocupado}>
          {ocupado ? 'Guardando…' : 'Guardar'}
        </button>
        <button className={`${ui.btn} ${ui.secundario}`} type="button" onClick={onCancelar}>
          Cancelar
        </button>
      </form>
      <p className={styles.muted}>
        {esPizza
          ? 'Las pizzas se cobran por tamaño: después de crearla, asígnale sus tamaños y precios.'
          : 'El precio base se usa en productos sin tamaños (por ejemplo las bebidas). Si el producto tiene tamaños, se cobra el precio de cada tamaño.'}
      </p>
    </section>
  )
}