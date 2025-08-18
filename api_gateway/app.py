import requests # type: ignore
from flask import Flask, jsonify, request # type: ignore
from flask_cors import CORS # type: ignore
import logging
from datetime import datetime
import os

app = Flask(__name__)
CORS(app)  # Habilitamos CORS para permitir peticiones desde otros dominios

# Configuración de logs
LOG_DIR = "logs"
if not os.path.exists(LOG_DIR):
    os.makedirs(LOG_DIR)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(f"{LOG_DIR}/api_gateway.log"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

AUTH_SERVICE_URL = 'http://localhost:5001'
USER_SERVICE_URL = 'http://localhost:5002'
TASK_SERVICE_URL = 'http://localhost:5003'

@app.before_request
def log_request_info():
    logger.info(f"Request: {request.method} {request.path} from {request.remote_addr}")

@app.after_request
def log_response_info(response):
    logger.info(f"Response: {response.status} for {request.method} {request.path}")
    return response

@app.errorhandler(Exception)
def handle_exception(e):
    logger.error(f"Error in API Gateway: {str(e)}", exc_info=True)
    return jsonify({"error": "Internal Server Error"}), 500

# Esta ruta redirige a la ruta de autenticación (auth service)
@app.route('/auth/<path:path>', methods=['GET', 'POST', 'PUT', 'DELETE'])
def proxy_auth(path):
    try:
        method = request.method
        url = f'{AUTH_SERVICE_URL}/{path}'
        logger.info(f"Proxying to Auth Service: {method} {url}")

        resp = requests.request(
            method=method,
            url=url,
            json=request.get_json(silent=True),
            headers={key: value for key, value in request.headers if key.lower() != 'host'}
        )

        logger.debug(f"Auth Service response: {resp.status_code} {resp.text}")
        return jsonify(resp.json()), resp.status_code
    except Exception as e:
        logger.error(f"Error proxying to Auth Service: {str(e)}")
        return jsonify({"error": str(e)}), 500

# Esta ruta redirige a la ruta del usuario (user service)
@app.route('/user/<path:path>', methods=['GET', 'POST', 'PUT', 'DELETE'])
def proxy_user(path):
    try:
        method = request.method
        url = f'{USER_SERVICE_URL}/{path}'
        logger.info(f"Proxying to User Service: {method} {url}")

        resp = requests.request(
            method=method,
            url=url,
            json=request.get_json(silent=True),
            headers={key: value for key, value in request.headers if key.lower() != 'host'}
        )

        logger.debug(f"User Service response: {resp.status_code} {resp.text}")
        return jsonify(resp.json()), resp.status_code
    except Exception as e:
        logger.error(f"Error proxying to User Service: {str(e)}")
        return jsonify({"error": str(e)}), 500

# Esta ruta redirige a la ruta de tareas (task service)
@app.route('/task/<path:path>', methods=['GET', 'POST', 'PUT', 'DELETE'])
def proxy_task(path):
    try:
        method = request.method
        url = f'{TASK_SERVICE_URL}/{path}'
        logger.info(f"Proxying to Task Service: {method} {url}")

        resp = requests.request(
            method=method,
            url=url,
            json=request.get_json(silent=True),
            headers={key: value for key, value in request.headers if key.lower() != 'host'}
        )

        logger.debug(f"Task Service response: {resp.status_code} {resp.text}")
        return jsonify(resp.json()), resp.status_code
    except Exception as e:
        logger.error(f"Error proxying to Task Service: {str(e)}")
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__': 
    logger.info("Starting API Gateway on port 5000")
    app.run(port=5000, debug=True)