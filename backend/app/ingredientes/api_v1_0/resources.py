from datetime import datetime, timedelta

from flask import Blueprint, Response, request
from flask_restful import Api, Resource
from flask_jwt_extended import jwt_required
from marshmallow import ValidationError
from sqlalchemy.orm import selectinload, undefer

from app.pedidos.servicio import es_bebida
from app.productos import imagenes
from app.productos.models import Producto
from app.util.decorador_admin import admin_required
from ..models import Ingrediente, IngredienteImagen, IngredienteTamano, ProductoIngrediente
from app.tamanos.models import Tamano
from .schemas import IngredienteSchema, ProductoIngredienteSchema, IngredienteTamanoSchema

ingredientes_v1_0_bp = Blueprint('ingredientes_v1_0_bp', __name__)
api = Api(ingredientes_v1_0_bp)

ingrediente_schema = IngredienteSchema()
ingredientes_schema = IngredienteSchema(many=True)
producto_ingrediente_schema = ProductoIngredienteSchema()
productos_ingrediente_schema = ProductoIngredienteSchema(many=True)
ingrediente_tamano_schema = IngredienteTamanoSchema()
ingredientes_tamanos_schema = IngredienteTamanoSchema(many=True)


def _cargar(schema, data, partial=False):
    """Valida con el schema. Devuelve (datos_limpios, None) o (None, (respuesta, 400))."""
    try:
        return schema.load(data, partial=partial), None
    except ValidationError as err:
        return None, (err.messages, 400)


class IngredientesListResource(Resource):
    @jwt_required()
    def get(self):
        """List all active ingredients"""
        # Una sola consulta extra para saber qué ingredientes tienen foto (sin traer los bytes).
        ingredientes = (
            Ingrediente.query.options(selectinload(Ingrediente.imagen)).filter_by(activo=True).all()
        )
        return ingredientes_schema.dump(ingredientes), 200

    @jwt_required()
    def post(self):
        """Create a new ingredient"""
        data, error = _cargar(ingrediente_schema, request.get_json())
        if error:
            return error

        ingrediente = Ingrediente(**data)
        ingrediente.save()
        return ingrediente_schema.dump(ingrediente), 201


class IngredienteResource(Resource):
    @jwt_required()
    def get(self, ingrediente_id):
        """Get a specific ingredient"""
        ingrediente = Ingrediente.query.get_or_404(ingrediente_id)
        return ingrediente_schema.dump(ingrediente), 200

    @jwt_required()
    def put(self, ingrediente_id):
        """Update an ingredient"""
        ingrediente = Ingrediente.query.get_or_404(ingrediente_id)
        data, error = _cargar(ingrediente_schema, request.get_json(), partial=True)
        if error:
            return error

        for key, value in data.items():
            setattr(ingrediente, key, value)
        ingrediente.save()
        return ingrediente_schema.dump(ingrediente), 200

    @jwt_required()
    def delete(self, ingrediente_id):
        """Delete an ingredient"""
        ingrediente = Ingrediente.query.get_or_404(ingrediente_id)
        ingrediente.delete()
        return '', 204


class IngredienteImagenResource(Resource):
    def get(self, ingrediente_id):
        """Foto del ingrediente.

        Pública a propósito, igual que la de los productos: una etiqueta <img> no puede mandar el
        token JWT y estas fotos no son información sensible. Se cachea con ETag; el frontend agrega
        ?v=<imagen_version> para ver al instante una foto recién cambiada."""
        imagen = (
            IngredienteImagen.query
            .options(undefer(IngredienteImagen.contenido))
            .filter_by(ingrediente_id=ingrediente_id)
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
    def put(self, ingrediente_id):
        """Sube o reemplaza la foto. multipart/form-data con el archivo en el campo "imagen"."""
        ingrediente = Ingrediente.query.get_or_404(ingrediente_id)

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

        imagen = ingrediente.imagen
        if imagen is None:
            imagen = IngredienteImagen(ingrediente_id=ingrediente.id)
        imagen.contenido = contenido
        imagen.tipo_mime = imagenes.TIPO_MIME
        imagen.actualizado = datetime.utcnow()
        imagen.save()
        return ingrediente_schema.dump(ingrediente), 200

    @admin_required
    def delete(self, ingrediente_id):
        """Quita la foto del ingrediente. Si no tenía, no pasa nada."""
        ingrediente = Ingrediente.query.get_or_404(ingrediente_id)
        if ingrediente.imagen is not None:
            ingrediente.imagen.delete()
        return '', 204


class ProductoIngredientesResource(Resource):
    @jwt_required()
    def get(self, producto_id):
        """List ingredients for a product"""
        # El ingrediente va anidado con su imagen_version: se precarga para no hacer una consulta por fila.
        producto_ingredientes = (
            ProductoIngrediente.query
            .options(selectinload(ProductoIngrediente.ingrediente).selectinload(Ingrediente.imagen))
            .filter_by(producto_id=producto_id)
            .all()
        )
        return productos_ingrediente_schema.dump(producto_ingredientes), 200

    @jwt_required()
    def post(self, producto_id):
        """Assign an ingredient to a product"""
        producto = Producto.query.get_or_404(producto_id)
        if es_bebida(producto):
            return {'error': f'"{producto.nombre}" es una bebida: no lleva ingredientes'}, 400
        data = request.get_json()
        if isinstance(data, dict):
            data = {**data, 'producto_id': producto_id}  # el id de la URL manda
        data, error = _cargar(producto_ingrediente_schema, data)
        if error:
            return error

        producto_ingrediente = ProductoIngrediente(**data)
        producto_ingrediente.save()
        return producto_ingrediente_schema.dump(producto_ingrediente), 201


class ProductoIngredienteResource(Resource):
    @jwt_required()
    def delete(self, producto_id, ingrediente_id):
        """Remove an ingredient from a product"""
        producto_ingrediente = ProductoIngrediente.query.get_or_404((producto_id, ingrediente_id))
        producto_ingrediente.delete()
        return '', 204


class IngredienteTamanoListResource(Resource):
    @jwt_required()
    def get(self):
        registros = IngredienteTamano.query.all()
        return ingrediente_tamano_schema.dump(registros, many=True), 200

    @jwt_required()
    def post(self):
        data, error = _cargar(ingrediente_tamano_schema, request.get_json())
        if error:
            return error

        ingrediente = Ingrediente.query.get(data['ingrediente_id'])
        if not ingrediente:
            return {'msg': 'Ingrediente no existe'}, 404

        tamano = Tamano.query.get(data['tamano_id'])
        if not tamano:
            return {'msg': 'Tamaño no existe'}, 404

        existing = IngredienteTamano.query.filter_by(
            ingrediente_id=data['ingrediente_id'],
            tamano_id=data['tamano_id']
        ).first()
        if existing:
            return {'msg': 'Configuración ya existe'}, 409

        registro = IngredienteTamano(**data)
        registro.save()
        return ingrediente_tamano_schema.dump(registro), 201


class IngredienteTamanoResource(Resource):
    @jwt_required()
    def get(self, ingrediente_id, tamano_id):
        registro = IngredienteTamano.query.get_or_404((ingrediente_id, tamano_id))
        return ingrediente_tamano_schema.dump(registro), 200

    @jwt_required()
    def put(self, ingrediente_id, tamano_id):
        registro = IngredienteTamano.query.get_or_404((ingrediente_id, tamano_id))
        data, error = _cargar(ingrediente_tamano_schema, request.get_json(), partial=True)
        if error:
            return error

        if 'precio_extra' in data:
            registro.precio_extra = data['precio_extra']

        registro.save()
        return ingrediente_tamano_schema.dump(registro), 200

    @jwt_required()
    def delete(self, ingrediente_id, tamano_id):
        registro = IngredienteTamano.query.get_or_404((ingrediente_id, tamano_id))
        registro.delete()
        return '', 204


api.add_resource(IngredientesListResource, '/api/v1.0/ingredientes/', endpoint='ingredientes_list')
api.add_resource(IngredienteResource, '/api/v1.0/ingredientes/<int:ingrediente_id>', endpoint='ingrediente_detail')
api.add_resource(IngredienteImagenResource, '/api/v1.0/ingredientes/<int:ingrediente_id>/imagen', endpoint='ingrediente_imagen')
#ingredientes tamanoooos
api.add_resource(IngredienteTamanoListResource, '/api/v1.0/ingredientes/tamanos/', endpoint='ingredientes_tamanos_list')
api.add_resource(IngredienteTamanoResource, '/api/v1.0/ingredientes/<int:ingrediente_id>/tamanos/<int:tamano_id>', endpoint='ingrediente_tamano_detail')

api.add_resource(ProductoIngredientesResource, '/api/v1.0/productos/<int:producto_id>/ingredientes', endpoint='producto_ingredientes')
api.add_resource(ProductoIngredienteResource, '/api/v1.0/productos/<int:producto_id>/ingredientes/<int:ingrediente_id>', endpoint='producto_ingrediente_detail')