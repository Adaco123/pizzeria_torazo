import { MarcoAdmin } from '../features/admin/MarcoAdmin.tsx'
import { PanelDueno } from '../features/panel/PanelDueno.tsx'

export function PanelDuenoPage() {
  return (
    <MarcoAdmin
      titulo="Panel del dueño"
      seccion="/admin/panel"
      descripcion="Un vistazo a cómo va el negocio. Cuenta los pedidos cobrados y no cancelados, en horario de Bolivia."
    >
      <PanelDueno />
    </MarcoAdmin>
  )
}
