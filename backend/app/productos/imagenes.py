"""Validación y reducción de las fotos de productos.

Lo que se guarda en la base nunca es el archivo original: se verifica que sea una
imagen real, se corrige la rotación de celular (EXIF), se achica y se vuelve a
codificar en WebP. Así una foto de 4 MB del celular queda en unos 50-100 KB.
"""
import io

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_BYTES = 5 * 1024 * 1024        # lo máximo que se acepta subir
MAX_PIXELES = 40_000_000           # protege de imágenes "bomba" (poco peso, enormes al abrir)
LADO_MAXIMO = 800                  # px del lado más largo; sobra para una tarjeta de menú
CALIDAD_WEBP = 82
FORMATOS_ACEPTADOS = {"JPEG", "PNG", "WEBP"}
TIPO_MIME = "image/webp"


class ImagenInvalida(Exception):
    """El archivo no sirve como foto; el mensaje se le muestra a quien la subió."""


def procesar(datos: bytes) -> bytes:
    """Devuelve la foto reducida en WebP, o lanza ImagenInvalida."""
    if not datos:
        raise ImagenInvalida("El archivo está vacío")
    if len(datos) > MAX_BYTES:
        raise ImagenInvalida("La imagen pesa más de 5 MB")

    try:
        with Image.open(io.BytesIO(datos)) as original:
            if original.format not in FORMATOS_ACEPTADOS:
                raise ImagenInvalida("Solo se aceptan imágenes JPG, PNG o WEBP")
            # El tamaño se conoce por la cabecera: se revisa antes de decodificar los píxeles.
            if original.width * original.height > MAX_PIXELES:
                raise ImagenInvalida("La imagen es demasiado grande en píxeles")

            imagen = ImageOps.exif_transpose(original)
            imagen = _sobre_fondo_blanco(imagen)
            imagen.thumbnail((LADO_MAXIMO, LADO_MAXIMO), Image.Resampling.LANCZOS)

            salida = io.BytesIO()
            imagen.save(salida, format="WEBP", quality=CALIDAD_WEBP, method=4)
            return salida.getvalue()
    except ImagenInvalida:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
        raise ImagenInvalida("El archivo no es una imagen válida") from None


def _sobre_fondo_blanco(imagen: Image.Image) -> Image.Image:
    """Pasa a RGB. Si tiene transparencia, la pone sobre blanco (como las tarjetas del menú)."""
    tiene_alfa = imagen.mode in ("RGBA", "LA") or (
        imagen.mode == "P" and "transparency" in imagen.info
    )
    if not tiene_alfa:
        return imagen.convert("RGB")
    con_alfa = imagen.convert("RGBA")
    fondo = Image.new("RGB", con_alfa.size, (255, 255, 255))
    fondo.paste(con_alfa, mask=con_alfa.getchannel("A"))
    return fondo
