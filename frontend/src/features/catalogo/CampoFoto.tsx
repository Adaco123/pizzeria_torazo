import { IMAGEN_ACEPTADA } from '../../apis/imagen.ts'
import ui from '../admin/Ui.module.css'
import styles from './Catalogo.module.css'
import type { CampoFotoEstado } from './useCampoFoto.ts'

interface Props {
  campo: CampoFotoEstado
  /** Para el texto alternativo de la vista previa: «Foto de <nombre>». */
  nombre: string
}

/** Campo «Foto (opcional)» de los formularios de productos e ingredientes. */
export function CampoFoto({ campo, nombre }: Props) {
  const { entrada, mostrada, elegir, quitarLaFoto } = campo
  return (
    <div className={`${styles.field} ${styles.grow}`}>
      <span>Foto (opcional)</span>
      <div className={styles.fotoCampo}>
        {mostrada ? (
          <img className={styles.fotoPrevia} src={mostrada} alt={`Foto de ${nombre}`} />
        ) : (
          <span className={styles.fotoVacia}>Sin foto</span>
        )}
        <div className={styles.fotoAcciones}>
          <button className={`${ui.btn} ${ui.secundario}`} type="button" onClick={() => entrada.current?.click()}>
            {mostrada ? 'Cambiar foto' : 'Elegir foto'}
          </button>
          {mostrada && (
            <button className={`${ui.btn} ${ui.peligro}`} type="button" onClick={quitarLaFoto}>
              Quitar foto
            </button>
          )}
        </div>
        <input ref={entrada} type="file" accept={IMAGEN_ACEPTADA.tipos.join(',')} hidden onChange={elegir} />
      </div>
      <small className={styles.muted}>JPG, PNG o WEBP de hasta 5 MB. Se guarda reducida para que cargue rápido.</small>
    </div>
  )
}
