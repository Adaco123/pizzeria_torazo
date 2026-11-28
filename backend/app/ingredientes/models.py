from datetime import datetime, timezone

from sqlalchemy.orm import deferred

from app.db import db, BaseModelMixin
class Ingrediente(db.Model, BaseModelMixin):
    __tablename__ = "ingredientes"

    id           = db.Column(db.Integer, primary_key=True)
    nombre       = db.Column(db.String(100), nullable=False)
    precio_extra = db.Column(db.Float, nullable=False, default=0)
    activo       = db.Column(db.Boolean, nullable=False, default=True)

    producto_ingredientes = db.relationship("ProductoIngrediente", back_populates="ingrediente")
    detalle_extras        = db.relationship("DetalleExtra", back_populates="ingrediente")
    precios_tamano        = db.relationship("IngredienteTamano", back_populates="ingrediente")
    imagen                = db.relationship("IngredienteImagen", back_populates="ingrediente",
                                            uselist=False, cascade="all, delete-orphan")

    def __init__(self, nombre, precio_extra=0, activo=True):
        self.nombre       = nombre
        self.precio_extra = precio_extra
        self.activo       = activo

    def __repr__(self):
        return f"<Ingrediente {self.nombre}>"

    @property
    def imagen_version(self):
        """Marca que cambia cada vez que se sube otra foto (None si no tiene).
        El frontend la agrega a la URL para saltarse la caché del navegador."""
        return self.imagen.version if self.imagen is not None else None


class IngredienteImagen(db.Model, BaseModelMixin):
    """Foto de un ingrediente, guardada en PostgreSQL ya reducida (ver productos/imagenes.py).

    Igual que ProductoImagen: tabla propia y `contenido` diferido, para que listar los
    ingredientes (hay más de 40) nunca arrastre los bytes de las fotos."""
    __tablename__ = "ingrediente_imagenes"

    ingrediente_id = db.Column(db.Integer, db.ForeignKey("ingredientes.id", ondelete="CASCADE"),
                               primary_key=True)
    contenido      = deferred(db.Column(db.LargeBinary, nullable=False))
    tipo_mime      = db.Column(db.String(50), nullable=False, default="image/webp")
    actualizado    = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    ingrediente = db.relationship("Ingrediente", back_populates="imagen")

    @property
    def version(self):
        """Milisegundos de la última subida: distinta en cada reemplazo."""
        return int(self.actualizado.replace(tzinfo=timezone.utc).timestamp() * 1000)

    def __repr__(self):
        return f"<IngredienteImagen ingrediente={self.ingrediente_id}>"


class IngredienteTamano(db.Model, BaseModelMixin):
    __tablename__ = 'ingrediente_tamano'

    ingrediente_id = db.Column(db.Integer, db.ForeignKey('ingredientes.id'), primary_key=True, nullable=False)
    tamano_id      = db.Column(db.Integer, db.ForeignKey('tamanos.id'),      primary_key=True, nullable=False)
    precio_extra   = db.Column(db.Float, nullable=False)

    ingrediente = db.relationship('Ingrediente', back_populates='precios_tamano')
    tamano      = db.relationship('Tamano',      back_populates='precios_ingrediente')

class ProductoIngrediente(db.Model, BaseModelMixin):
    __tablename__ = "producto_ingrediente"

    producto_id    = db.Column(db.Integer, db.ForeignKey("productos.id"),    primary_key=True)
    ingrediente_id = db.Column(db.Integer, db.ForeignKey("ingredientes.id"), primary_key=True)

    producto    = db.relationship("Producto",    back_populates="producto_ingredientes")
    ingrediente = db.relationship("Ingrediente", back_populates="producto_ingredientes")

    def __init__(self, producto_id, ingrediente_id):
        self.producto_id    = producto_id
        self.ingrediente_id = ingrediente_id

    def __repr__(self):
        return f"<ProductoIngrediente producto={self.producto_id} ing={self.ingrediente_id}>"

