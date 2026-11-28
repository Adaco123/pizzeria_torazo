from datetime import datetime, timezone

from sqlalchemy.orm import deferred

from app.db import db, BaseModelMixin

class Combo(db.Model, BaseModelMixin):
    __tablename__ = "combos"

    id     = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(100), nullable=False)
    precio = db.Column(db.Float, nullable=False)
    activo = db.Column(db.Boolean, nullable=False, default=True)

    combo_productos = db.relationship("ComboProducto", back_populates="combo",
                                      cascade="all, delete-orphan")
    detalles_pedido = db.relationship("DetallePedido", back_populates="combo")
    imagen          = db.relationship("ComboImagen", back_populates="combo",
                                      uselist=False, cascade="all, delete-orphan")

    def __init__(self, nombre, precio, activo=True):
        self.nombre = nombre
        self.precio = precio
        self.activo = activo

    def __repr__(self):
        return f"<Combo {self.nombre}>"

    @property
    def imagen_version(self):
        """Marca que cambia cada vez que se sube otra foto (None si no tiene).
        El frontend la agrega a la URL para saltarse la caché del navegador."""
        return self.imagen.version if self.imagen is not None else None


class ComboImagen(db.Model, BaseModelMixin):
    """Foto de un combo, guardada en PostgreSQL ya reducida (ver productos/imagenes.py).

    Igual que ProductoImagen e IngredienteImagen: tabla propia y `contenido` diferido, para que
    listar los combos nunca arrastre los bytes de las fotos."""
    __tablename__ = "combo_imagenes"

    combo_id    = db.Column(db.Integer, db.ForeignKey("combos.id", ondelete="CASCADE"), primary_key=True)
    contenido   = deferred(db.Column(db.LargeBinary, nullable=False))
    tipo_mime   = db.Column(db.String(50), nullable=False, default="image/webp")
    actualizado = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    combo = db.relationship("Combo", back_populates="imagen")

    @property
    def version(self):
        """Milisegundos de la última subida: distinta en cada reemplazo."""
        return int(self.actualizado.replace(tzinfo=timezone.utc).timestamp() * 1000)

    def __repr__(self):
        return f"<ComboImagen combo={self.combo_id}>"


class ComboProducto(db.Model, BaseModelMixin):
    __tablename__ = "combo_producto"

    combo_id    = db.Column(db.Integer, db.ForeignKey("combos.id"),    primary_key=True)
    producto_id = db.Column(db.Integer, db.ForeignKey("productos.id"), primary_key=True)
    cantidad    = db.Column(db.Integer, nullable=False, default=1)

    combo    = db.relationship("Combo",    back_populates="combo_productos")
    producto = db.relationship("Producto", back_populates="combo_productos")

    def __init__(self, combo_id, producto_id, cantidad=1):
        self.combo_id    = combo_id
        self.producto_id = producto_id
        self.cantidad    = cantidad

    def __repr__(self):
        return f"<ComboProducto combo={self.combo_id} producto={self.producto_id}>"

