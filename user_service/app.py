import sys
import os
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from flask import Flask, jsonify, request # type: ignore
import pyotp # type: ignore
import qrcode # type: ignore
from io import BytesIO
import base64
import jwt # type: ignore
import sqlite3
from werkzeug.security import generate_password_hash, check_password_hash # type: ignore
import datetime
import re
from shared_db.db import get_db_connection, init_db
from flask_cors import CORS # type: ignore
import logging
from datetime import datetime
import os

app = Flask(__name__)
CORS(app)
SECRET_KEY = "a8f3c9d2f021ae6b8b76935b8e7f89ad28d76f9d29e3a1cf21e8b2c91566f51a"

# Configuración de logs
LOG_DIR = "logs"
if not os.path.exists(LOG_DIR):
    os.makedirs(LOG_DIR)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(f"{LOG_DIR}/auth_service.log"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

def validate_username(username: str) -> bool:
    """Valida longitud y caracteres del nombre de usuario."""
    return bool(username and 3 <= len(username) <= 50 and re.match(r'^[a-zA-Z0-9_]+$', username))

def validate_password(password: str) -> bool:
    """Valida que la contraseña tenga al menos 8 caracteres."""
    return bool(password and len(password) >= 8)

@app.before_request
def log_request_info():
    logger.info(f"Request: {request.method} {request.path} from {request.remote_addr}")

@app.after_request
def log_response_info(response):
    logger.info(f"Response: {response.status} for {request.method} {request.path}")
    return response

@app.errorhandler(Exception)
def handle_exception(e):
    logger.error(f"Error in Auth Service: {str(e)}", exc_info=True)
    return jsonify({"error": "Internal Server Error"}), 500

# ===================== Ruta para registrar usuarios =====================
@app.route('/register_user', methods=['POST'])
def register_user():
    """Registra un nuevo usuario y genera un código QR para MFA."""
    try:
        data = request.get_json()
        logger.info(f"Register user request: {data}")
        
        required_fields = ['username', 'password', 'status']
        if not all(field in data for field in required_fields):
            logger.warning("Missing required fields in register user request")
            return jsonify({
                "statusCode": 400,
                "intData": {
                    "message": "Todos los campos son requeridos",
                    "data": None
                }
            })
        
        username = data['username']
        password = data['password']
        status = data['status']
        
        if not validate_username(username):
            logger.warning(f"Invalid username format: {username}")
            return jsonify({
                "statusCode": 400,
                "intData": {
                    "message": "Nombre de usuario inválido (3-50 caracteres, solo letras, números y guiones bajos)",
                    "data": None
                }
            })
        if not validate_password(password):
            logger.warning("Password too short")
            return jsonify({
                "statusCode": 400,
                "intData": {
                    "message": "La contraseña debe tener al menos 8 caracteres",
                    "data": None
                }
            })
        
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            
            # Verificar si el username ya existe
            cursor.execute("SELECT 1 FROM users WHERE username = ?", (username,))
            if cursor.fetchone():
                conn.close()
                logger.warning(f"Username already exists: {username}")
                return jsonify({
                    "statusCode": 400,
                    "intData": {
                        "message": "Nombre de usuario ya registrado",
                        "data": None
                    }
                })
            
            # Generar secreto TOTP
            secret = pyotp.random_base32()
            totp = pyotp.TOTP(secret)
            provisioning_uri = totp.provisioning_uri(name=username, issuer_name='MFA-App')
            
            # Generar código QR
            qr = qrcode.QRCode()
            qr.add_data(provisioning_uri)
            qr.make(fit=True)
            img = qr.make_image(fill_color="black", back_color="white")
            buffered = BytesIO()
            img.save(buffered)
            qr_code = base64.b64encode(buffered.getvalue()).decode('utf-8')
            
            # Hash de la contraseña
            hashed_password = generate_password_hash(password)
            
            cursor.execute(
                """INSERT INTO users (username, password, status, two_factor_secret, two_factor_enabled)
                   VALUES (?, ?, ?, ?, ?)""",
                (username, hashed_password, status, secret, True)
            )
            conn.commit()
            conn.close()
            
            logger.info(f"User registered successfully: {username}")
            return jsonify({
                "statusCode": 201,
                "intData": {
                    "message": "Usuario registrado exitosamente",
                    "data": {
                        "qr_code": f"data:image/png;base64,{qr_code}",
                        "secret": secret
                    }
                }
            })
        except sqlite3.Error as e:
            logger.error(f"Database error in register_user: {str(e)}")
            return jsonify({
                "statusCode": 500,
                "intData": {
                    "message": f"Error en la base de datos: {str(e)}",
                    "data": None
                }
            })
    except Exception as e:
        logger.error(f"Unexpected error in register_user: {str(e)}")
        return jsonify({
            "statusCode": 500,
            "intData": {
                "message": "Error interno del servidor",
                "data": None
            }
        })

# ===================== Ruta para iniciar sesión =====================
@app.route('/login', methods=['POST'])
def login():
    """Autentica usuarios, verifica OTP y genera token JWT."""
    try:
        data = request.get_json()
        logger.info(f"Login attempt for user: {data.get('username')}")
        username = data.get('username')
        password = data.get('password')
        otp = data.get('otp')
        
        if not username or not password or not otp:
            logger.warning("Missing username, password or OTP in login request")
            return jsonify({
                "statusCode": 400,
                "intData": {
                    "message": "Usuario, contraseña y OTP son requeridos",
                    "data": None
                }
            })
        
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("SELECT id, username, password, status, two_factor_secret, two_factor_enabled FROM users WHERE username = ?", (username,))
            user = cursor.fetchone()
            conn.close()
            
            if not user or not check_password_hash(user["password"], password):
                logger.warning(f"Invalid credentials for user: {username}")
                return jsonify({
                    "statusCode": 401,
                    "intData": {
                        "message": "Credenciales incorrectas",
                        "data": None
                    }
                })
            
            if user["two_factor_enabled"]:
                totp = pyotp.TOTP(user["two_factor_secret"])
                if not totp.verify(otp, valid_window=1):
                    logger.warning(f"Invalid OTP for user: {username}")
                    return jsonify({
                        "statusCode": 401,
                        "intData": {
                            "message": "Código OTP inválido",
                            "data": None
                        }
                    })
            
            payload = {
                'user_id': user["id"],
                'username': user["username"],
                'exp': datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=5)
            }
            token = jwt.encode(payload, SECRET_KEY, algorithm='HS256')
            
            logger.info(f"Login successful for user: {username}")
            return jsonify({
                "statusCode": 200,
                "intData": {
                    "message": "Login exitoso",
                    "token": token
                }
            })
        except sqlite3.Error as e:
            logger.error(f"Database error in login: {str(e)}")
            return jsonify({
                "statusCode": 500,
                "intData": {
                    "message": f"Error en la base de datos: {str(e)}",
                    "data": None
                }
            })
    except Exception as e:
        logger.error(f"Unexpected error in login: {str(e)}")
        return jsonify({
            "statusCode": 500,
            "intData": {
                "message": "Error interno del servidor",
                "data": None
            }
        })


if __name__ == '__main__':
    logger.info("Starting Auth Service on port 5001")
    init_db()
    app.run(port=5001, debug=True)