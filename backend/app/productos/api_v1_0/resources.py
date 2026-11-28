from datetime import datetime, timedelta

from flask import Blueprint, Response, request
from flask_restful import Api, Resource
from flask_jwt_extended import jwt_required
from sqlalchemy.orm import selectinload, undefer

from app.db import db
from app.util.decorador_admin import admin_required
from .. import imagenes
from ..models import Categoria, Producto, ProductoImagen, ProductoTamano
from marshmallow import ValidationError
from app.movimientos import servicio as movimientos_servicio
from app.pedidos import servicio
from app.pedidos.api_v1_0.schemas import AgotadoSchema
from app.pedidos.servicio import manejar_reglas, primer_mensaje
from .schemas import CategoriaSchema, ProductoSchema, ProductoTamanoSchema

productos_v1_0_bp = Blueprint('productos_v1_0_bp', __name__)
api = Api(productos_v1_0_bp)

categoria_schema = CategoriaSchema()
categorias_schema = CategoriaSchema(many=True)
producto_schema = ProductoSchema()
productos_schema = ProductoSchema(many=True)
agotado_schema = AgotadoSchema()
producto_tamano_schema = ProductoTamanoSchema()
productos_tamano_schema = ProductoTamanoSchema(many=True)

# Categorias que el sistema espera (el orden fija el id autoincremental).
# Los nombres importan: turnos, pedidos y stock buscan 'pizzas' / 'bebidas'.
CATEGORIAS_POR_DEFECTO = ["pizzas", "bebidas", "otros"]


def _asegurar_categorias_por_defecto():
    """Crea las categorias base que falten, sin tocar las existentes."""
    existentes = {c.nombre.lower() for c in Categoria.query.all()}
    faltantes = [n for n in CATEGORIAS_POR_DEFECTO if n not in existentes]
    for nombre in faltantes:
        db.session.add(Categoria(nombre=nombre))
    if faltantes:
        db.session.commit()



def _completar_precio_pizza(data):
    """Las pizzas se cobran por tamano: su precio base es opcional y queda en 0.
    Para el resto de productos el precio base sigue siendo obligatorio."""
    if not isinstance(data, dict) or data.get('precio_base') not in (None, ''):
        return data
    categoria_id = data.get('categoria_id')
    categoria = Categoria.query.get(categoria_id) if isinstance(categoria_id, int) else None
    if categoria and categoria.nombre.strip().lower() in ('pizza', 'pizzas'):
        data = {**data, 'precio_base': 0}
    return data


class CategoriasListResource(Resource):
    @jwt_required()
    def get(self):
        """List all categories"""
        _asegurar_categorias_por_defecto()
        categorias = Categoria.query.all()
        return {'message':'Sin problemas','data':categorias_schema.dump(categorias)}, 200

    @jwt_required()
    def post(self):
        """Create a new category"""
        data = request.get_json()
        errors = categoria_schema.validate(data)
        if errors:
            return errors, 400
        
        categoria = Categoria(**data)
        categoria.save()
        return categoria_schema.dump(categoria), 201


class CategoriaResource(Resource):
    @jwt_required()
    def get(self, categoria_id):
        """Get a specific category"""
        categoria = Categoria.query.get_or_404(categoria_id)
        return categoria_schema.dump(categoria), 200

    @jwt_required()
    def put(self, categoria_id):
        """Update a category"""
        categoria = Categoria.query.get_or_404(categoria_id)
        data = request.get_json()
        errors = categoria_schema.validate(data, partial=True)
        if errors:
            return errors, 400
        
        for key, value in data.items():
            setattr(categoria, key, value)
        categoria.save()
        return categoria_schema.dump(categoria), 200

    @jwt_required()
    def delete(self, categoria_id):
        """Delete a category"""
        categoria = Categoria.query.get_or_404(categoria_id)
        categoria.delete()
        return '', 204


class CategoriaToggleActiveResource(Resource):
    @jwt_required()
    def patch(self, categoria_id):
        """Activate/deactivate a category"""
        categoria = Categoria.query.get_or_404(categoria_id)
        categoria.activo = not categoria.activo
        categoria.save()
        return categoria_schema.dump(categoria), 200

class ProductosListResource(Resource):
    @jwt_required()
    def get(self):
        """List all products"""
        # Una sola consulta extra para saber qué productos tienen foto (sin traer los bytes).
        productos = Producto.query.options(selectinload(Producto.imagen)).all()
        return productos_schema.dump(productos), 200

    @jwt_required()
    def post(self):
        """Create a new product"""
        _asegurar_categorias_por_defecto()
        data = _completar_precio_pizza(request.get_json())
        errors = producto_schema.validate(data)
        if errors:
            return errors, 400
        
        producto = Producto(**data)
        producto.save()
        return producto_schema.dump(producto), 201


class ProductoResource(Resource):
    @jwt_required()
    def get(self, producto_id):
        """Get a specific product"""
        producto = Producto.query.get_or_404(producto_id)
        return producto_schema.dump(producto), 200

    @jwt_required()
    def put(self, producto_id):
        """Update a product"""
        producto = Producto.query.get_or_404(producto_id)
        data = request.get_json()
        if isinstance(data, dict):
            # "agotado", "stock" e "imagen_version" solo cambian por sus propios endpoints, con control de roles
            data = {k: v for k, v in data.items() if k not in ('agotado', 'stock', 'imagen_version')}
        errors = producto_schema.validate(data, partial=True)
        if errors:
            return errors, 400
        
        for key, value in data.items():
            setattr(producto, key, value)
        producto.save()
        return producto_schema.dump(producto), 200

    @jwt_required()
    def delete(self, producto_id):
        """Delete a product"""
        producto = Producto.query.get_or_404(producto_id)
        producto.delete()
        return '', 204


class ProductoToggleActiveResource(Resource):
    @jwt_required()
    def patch(self, producto_id):
        """Activate/deactivate a product"""
        producto = Producto.query.get_or_404(producto_id)
        producto.activo = not producto.activo
        producto.save()
        return producto_schema.dump(producto), 200


class ProductoAgotadoResource(Resource):
    @jwt_required()
    @manejar_reglas
    def patch(self, producto_id):
        """Marca o desmarca un producto como agotado. JSON: { "agotado": true }"""
        producto = Producto.query.get_or_404(producto_id)
        try:
            datos = agotado_schema.load(request.get_json() or {})
        except ValidationError as err:
            return {'success': False, 'error': primer_mensaje(err.messages)}, 400
        servicio.marcar_agotado(producto, datos['agotado'])
        return producto_schema.dump(producto), 200


class ProductoImagenResource(Resource):
    def get(self, producto_id):
        """Foto del producto.

        Es pública a propósito: una etiqueta <img> no puede mandar el token JWT, y las
        fotos del menú no son información sensible. Se cachea con ETag; el frontend
        agrega ?v=<imagen_version> para ver al instante una foto recién cambiada."""
        imagen = (
            ProductoImagen.query
            .options(undefer(ProductoImagen.contenido))
            .filter_by(producto_id=producto_id)
            .first()
        )
        if imagen is None:
            return {'msg': 'Not Found error'}, 404

        respuesta = Response(imagen.contenido, mimetype=imagen.tipo_mime)
        respuesta.set_etag(str(imagen.version))
        respuesta.cache_control.public = True
        respuesta.cache_control.max_age = int(timedelta(hours=1).total_seconds())
        return respuesta.make_conditional(request)

    @admin_required
    def put(self, producto_id):
        """Sube o reemplaza la foto. multipart/form-data con el archivo en el campo "imagen"."""
        producto = Producto.query.get_or_404(producto_id)

        # Se corta antes de leer el cuerpo si ya se sabe que es enorme.
        if request.content_length and request.content_length > imagenes.MAX_BYTES + 100_000:
            return {'error': 'La imagen pesa más de 5 MB'}, 413
        archivo = request.files.get('imagen')
        if archivo is None:
            return {'error': 'Falta el archivo en el campo "imagen"'}, 400

        try:
            contenido = imagenes.procesar(archivo.read(imagenes.MAX_BYTES + 1))
        except imagenes.ImagenInvalida as error:
            return {'error': str(error)}, 400

        imagen = producto.imagen
        if imagen is None:
            imagen = ProductoImagen(producto_id=producto.id)
        imagen.contenido = contenido
        imagen.tipo_mime = imagenes.TIPO_MIME
        imagen.actualizado = datetime.utcnow()
        imagen.save()
        return producto_schema.dump(producto), 200

    @admin_required
    def delete(self, producto_id):
        """Quita la foto del producto. Si no tenía, no pasa nada."""
        producto = Producto.query.get_or_404(producto_id)
        if producto.imagen is not None:
            producto.imagen.delete()
        return '', 204


class ProductosByCategoriaResource(Resource):
    @jwt_required()
    def get(self, categoria_id):
        """List products by category"""
        productos = Producto.query.filter_by(categoria_id=categoria_id).all()
        return productos_schema.dump(productos), 200

class ProductoTamanosResource(Resource):
    @jwt_required()
    def get(self, producto_id):
        # Las bebidas no tienen tamaños (aunque queden filas viejas en la base).
        if servicio.es_bebida(Producto.query.get(producto_id)):
            return [], 200

        producto_tamanos = ProductoTamano.query.filter_by(
            producto_id=producto_id
        ).all()

        resultado = []

        for pt in producto_tamanos:
            resultado.append({
                "tamano_id": pt.tamano_id,
                "tamano": pt.tamano.nombre,
                "precio": pt.precio
            })

        return resultado, 200

    @jwt_required()
    def post(self, producto_id):
        """Assign a size to a product with price"""
        producto = Producto.query.get_or_404(producto_id)
        if servicio.es_bebida(producto):
            return {'error': f'"{producto.nombre}" es una bebida: las bebidas no tienen tamaños'}, 400
        data = request.get_json()
        data['producto_id'] = producto_id
        errors = producto_tamano_schema.validate(data)
        if errors:
            return errors, 400
        
        producto_tamano = ProductoTamano(**data)
        producto_tamano.save()
        return producto_tamano_schema.dump(producto_tamano), 201


class ProductoTamanoResource(Resource):
    @jwt_required()
    def delete(self, producto_id, tamano_id):
        """Remove a size from a product"""
        producto_tamano = ProductoTamano.query.get_or_404((producto_id, tamano_id))
        producto_tamano.delete()
        return '', 204
#bebidas
class ProductoStockResource(Resource):
    @jwt_required()
    def get(self, producto_id):
        """Ver stock actual de una bebida"""
        producto = Producto.query.get_or_404(producto_id)
        
        if producto.categoria.nombre.lower() != 'bebidas':
            return {'message': 'Este producto no es una bebida'}, 400
        
        return {
            'producto_id': producto.id,
            'nombre': producto.nombre,
            'stock': producto.stock
        }, 200

    @jwt_required()
    def post(self, producto_id):
        """Añadir stock a una bebida"""
        producto = Producto.query.get_or_404(producto_id)

        data = request.get_json() or {}
        cantidad = data.get('cantidad')

        if not isinstance(cantidad, int) or isinstance(cantidad, bool) or cantidad <= 0:
            return {'message': 'La cantidad debe ser un entero mayor a 0'}, 400

        try:
            # Igual que /api/stock/movimientos: queda en el historial con quién y cuándo.
            movimientos_servicio.registrar_entrada(producto, cantidad)
        except servicio.ReglaNegocio as error:
            return {'message': error.mensaje}, error.status

        return {
            'message': f'Stock actualizado para {producto.nombre}',
            'stock_actual': producto.stock
        }, 200


class ProductosStockListResource(Resource):
    @jwt_required()
    def get(self):
        """Ver stock de todas las bebidas"""
        productos = (
            Producto.query
            .join(Categoria)
            .filter(Categoria.nombre.ilike('bebidas'))
            .all()
        )

        hoy = movimientos_servicio.resumen_del_dia([p.id for p in productos])
        return {
            'data': [
                {
                    'producto_id': p.id,
                    'nombre': p.nombre,
                    'stock': p.stock,
                    'agotado': (p.stock or 0) <= 0,
                    # Desde las 00:00 de hoy (hora de Bolivia): lo que llegó y lo que se vendió.
                    'entradas_hoy': hoy.get(p.id, {}).get('entradas', 0),
                    'vendidas_hoy': hoy.get(p.id, {}).get('vendidas', 0),
                }
                for p in productos
            ]
        }, 200
api.add_resource(ProductoStockResource, '/api/v1.0/productos/<int:producto_id>/stock', endpoint='producto_stock')
api.add_resource(ProductosStockListResource, '/api/v1.0/productos/stock/bebidas', endpoint='productos_stock_list')

api.add_resource(CategoriasListResource, '/api/v1.0/categorias/', endpoint='categorias_list')
api.add_resource(CategoriaResource, '/api/v1.0/categorias/<int:categoria_id>', endpoint='categoria_detail')
api.add_resource(CategoriaToggleActiveResource, '/api/v1.0/categorias/<int:categoria_id>/toggle-active', endpoint='categoria_toggle_active')

api.add_resource(ProductosListResource, '/api/v1.0/productos/', endpoint='productos_list')
api.add_resource(ProductoResource, '/api/v1.0/productos/<int:producto_id>', endpoint='producto_detail')
api.add_resource(ProductoToggleActiveResource, '/api/v1.0/productos/<int:producto_id>/toggle-active', endpoint='producto_toggle_active')
api.add_resource(ProductoAgotadoResource, '/api/v1.0/productos/<int:producto_id>/agotado', endpoint='producto_agotado')
api.add_resource(ProductoImagenResource, '/api/v1.0/productos/<int:producto_id>/imagen', endpoint='producto_imagen')
api.add_resource(ProductosByCategoriaResource, '/api/v1.0/categorias/<int:categoria_id>/productos', endpoint='productos_by_categoria')
#pizza con tramanos
api.add_resource(ProductoTamanosResource, '/api/v1.0/productos/<int:producto_id>/tamanos', endpoint='producto_tamanos')
#elemenar
api.add_resource(ProductoTamanoResource, '/api/v1.0/productos/<int:producto_id>/tamanos/<int:tamano_id>', endpoint='producto_tamano_detail')