import { useEffect, useState } from 'react'
import { categoriasApi } from '../../apis/categorias.ts'
import { combosApi } from '../../apis/combos.ts'
import { ingredientesApi } from '../../apis/ingredientes.ts'
import { productosApi } from '../../apis/productos.ts'
import { tamanosApi } from '../../apis/tamanos.ts'
import type { Categoria } from '../../apis/categorias.ts'
import type { Combo } from '../../apis/combos.ts'
import type { Ingrediente, IngredienteTamano } from '../../apis/ingredientes.ts'
import type { Producto } from '../../apis/productos.ts'
import type { Tamano } from '../../apis/tamanos.ts'
import { esAbort, mensajeDeError } from '../../utils/formato.ts'
import { useRefresco } from '../../hooks/useRefresco.ts'
import { alCambiarElStock } from './avisoStock.ts'

const REFRESCO_PRODUCTOS_MS = 10_000

export interface Catalogo {
  categorias: Categoria[]
  productos: Producto[]
  combos: Combo[]
  ingredientes: Ingrediente[]
  tamanos: Tamano[]
  /** Precio de cada extra según el tamaño de la pizza. */
  preciosExtra: IngredienteTamano[]
}

/** Todo lo que se puede vender, cargado una sola vez. */
export function useCatalogo() {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const opts = { signal: controller.signal }

    Promise.all([
      categoriasApi.listar(opts),
      productosApi.listar(opts),
      combosApi.listar(opts),
      ingredientesApi.listar(opts),
      tamanosApi.listar(opts),
      // Si falla, los extras se muestran con su precio base en vez de bloquear la caja.
      ingredientesApi.listarPreciosPorTamano(opts).catch((): IngredienteTamano[] => []),
    ])
      .then(([categorias, productos, combos, ingredientes, tamanos, preciosExtra]) => {
        setCatalogo({ categorias, productos, combos, ingredientes, tamanos, preciosExtra })
      })
      .catch((e: unknown) => {
        if (!esAbort(e)) setError(mensajeDeError(e))
      })

    return () => controller.abort()
  }, [])

  /** Vuelve a leer productos (stock, agotados) y combos ya, sin esperar el refresco. */
  function recargarProductos(): void {
    Promise.all([productosApi.listar(), combosApi.listar()])
      .then(([productos, combos]) => setCatalogo((actual) => (actual ? { ...actual, productos, combos } : actual)))
      .catch(() => {
        /* se conserva la lista anterior */
      })
  }

  // Otro dispositivo puede cambiar stock, agotados o precios de combos mientras la caja está abierta:
  // se relee cada 10 s y al volver a la pestaña. El servidor igual valida al cobrar.
  useRefresco(recargarProductos, REFRESCO_PRODUCTOS_MS)

  // Si alguien registra o ajusta stock (en esta u otra pantalla abierta), se relee al instante.
  useEffect(() => alCambiarElStock(recargarProductos), [])

  return { catalogo, error, recargarProductos }
}