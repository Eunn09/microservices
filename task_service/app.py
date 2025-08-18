import sys
import os
import datetime
from flask import Flask, jsonify, request # type: ignore
import sqlite3
from functools import wraps
import jwt # type: ignore
from flask_cors import CORS # type: ignore
import logging
import os

app = Flask(__name__)
CORS(app)

# Configuración de logs
LOG_DIR = "logs"
if not os.path.exists(LOG_DIR):
    os.makedirs(LOG_DIR)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(f"{LOG_DIR}/task_service.log"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Clave secreta para JWT
SECRET_KEY = "a8f3c9d2f021ae6b8b76935b8e7f89ad28d76f9d29e3a1cf21e8b2c91566f51a"

def validate_date(date_str: str) -> bool:
    """Valida formato de fecha (YYYY-MM-DD)."""
    try:
        datetime.datetime.strptime(date_str, '%Y-%m-%d')
        return True
    except ValueError:
        return False

# Conexión a la base de datos
def get_db_connection() -> sqlite3.Connection:
    """Crea conexión a la base de datos con row_factory."""
    db_path = os.path.join(os.path.dirname(__file__), "database.db")
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn

# Inicialización de la base de datos
def init_db():
    db_path = os.path.join(os.path.dirname(__file__), "database.db")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT NOT NULL,
            created_at DATE NOT NULL,
            dead_line DATE NOT NULL,                   
            status TEXT NOT NULL,
            is_alive boolean NOT NULL,
            created_by TEXT NOT NULL
        )
    """)

    # Insertar tareas de prueba
    tasks = [
        ('name1', 'first task', '2002-06-03', '2002-06-10', 'done', 1, 'Manuel'),
        ('name2', 'second task', '2004-04-04', '2004-04-14', 'incomplete', 1, 'Puga')
    ]
    
    for task in tasks:
        name, description, created_at, dead_line, status, is_alive, created_by = task
        cursor.execute(
            """INSERT INTO tasks (name, description, created_at, dead_line, status, is_alive, created_by)
               SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM tasks WHERE name = ?)""",
            (name, description, created_at, dead_line, status, is_alive, created_by, name)
        )
    
    conn.commit()
    conn.close()

@app.before_request
def log_request_info():
    logger.info(f"Request: {request.method} {request.path} from {request.remote_addr}")

@app.after_request
def log_response_info(response):
    logger.info(f"Response: {response.status} for {request.method} {request.path}")
    return response

@app.errorhandler(Exception)
def handle_exception(e):
    logger.error(f"Error in Task Service: {str(e)}", exc_info=True)
    return jsonify({"error": "Internal Server Error"}), 500

# ===================== DECORADOR JWT =====================

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization')
        if not token:
            logger.warning("No token provided")
            return jsonify({'message': 'Token requerido', 'status': 'error'}), 401
        try:
            if token.startswith("Bearer "):
                token = token.split(" ")[1]
            decoded = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
            request.user = decoded
            logger.debug(f"Authenticated user: {decoded['username']}")
        except jwt.ExpiredSignatureError:
            logger.warning("Expired token")
            return jsonify({'message': 'Token expirado', 'status': 'error'}), 401
        except jwt.InvalidTokenError:
            logger.warning("Invalid token")
            return jsonify({'message': 'Token inválido', 'status': 'error'}), 401
        return f(*args, **kwargs)
    return decorated

# ===================== Ruta para obtener todas las tareas =====================

@app.route('/tasks', methods=['GET'])
@token_required
def get_all_tasks():
    """Lista todas las tareas."""
    try:
        logger.info("Fetching all tasks")
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, description, created_at, dead_line, status, is_alive, created_by FROM tasks")
        tasks = cursor.fetchall()
        conn.close()
        
        logger.info(f"Found {len(tasks)} tasks")
        return jsonify({
            "statusCode": 200,
            "intData": {
                "message": "Tasks retrieved successfully",
                "data": [{
                    "id": task["id"],
                    "name": task["name"],
                    "description": task["description"],
                    "created_at": task["created_at"],
                    "dead_line": task["dead_line"],
                    "status": task["status"],
                    "is_alive": task["is_alive"],
                    "created_by": task["created_by"]
                } for task in tasks]
            }
        })
    except sqlite3.Error as e:
        logger.error(f"Database error in get_all_tasks: {str(e)}")
        return jsonify({"message": f"Error en la base de datos: {str(e)}", "status": "error"}), 500

# ===================== Ruta para obtener tarea por id =====================

@app.route('/tasks/<int:task_id>', methods=['GET'])
@token_required
def get_task_by_id(task_id):
    """Obtiene información de una tarea por ID."""
    try:
        logger.info(f"Fetching task with ID: {task_id}")
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, description, created_at, dead_line, status, is_alive, created_by FROM tasks WHERE id = ?", (task_id,))
        task = cursor.fetchone()
        conn.close()
        
        if not task:
            logger.warning(f"Task not found with ID: {task_id}")
            return jsonify({
                "statusCode": 404,
                "intData": {
                    "message": "Task not found",
                    "data": None
                }
            })
        
        logger.info(f"Task found: {task['name']}")
        return jsonify({
            "statusCode": 200,
            "intData": {
                "message": "Task retrieved successfully",
                "data": {
                    "id": task["id"],
                    "name": task["name"],
                    "description": task["description"],
                    "created_at": task["created_at"],
                    "dead_line": task["dead_line"],
                    "status": task["status"],
                    "is_alive": task["is_alive"],
                    "created_by": task["created_by"]
                }
            }
        })
    except sqlite3.Error as e:
        logger.error(f"Database error in get_task_by_id: {str(e)}")
        return jsonify({"message": f"Error en la base de datos: {str(e)}", "status": "error"}), 500

# ===================== Ruta para obtener tareas por creador =====================

@app.route('/tasks/user/<string:created_by>', methods=['GET'])
@token_required
def get_tasks_by_creator(created_by):
    """Obtiene todas las tareas creadas por un usuario específico."""
    try:
        logger.info(f"Fetching tasks created by: {created_by}")
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, name, description, created_at, dead_line, status, is_alive, created_by FROM tasks WHERE created_by = ?",
            (created_by,)
        )
        tasks = cursor.fetchall()
        conn.close()
        
        if not tasks:
            logger.info(f"No tasks found for user: {created_by}")
            return jsonify({
                "statusCode": 404,
                "intData": {
                    "message": "No tasks found for this user",
                    "data": []
                }
            })
        
        logger.info(f"Found {len(tasks)} tasks for user: {created_by}")
        return jsonify({
            "statusCode": 200,
            "intData": {
                "message": "Tasks retrieved successfully",
                "data": [{
                    "id": task["id"],
                    "name": task["name"],
                    "description": task["description"],
                    "created_at": task["created_at"],
                    "dead_line": task["dead_line"],
                    "status": task["status"],
                    "is_alive": task["is_alive"],
                    "created_by": task["created_by"]
                } for task in tasks]
            }
        })
    except sqlite3.Error as e:
        logger.error(f"Database error in get_tasks_by_creator: {str(e)}")
        return jsonify({"message": f"Error en la base de datos: {str(e)}", "status": "error"}), 500

# ===================== Ruta para registrar tareas =====================

@app.route('/register_task', methods=['POST'])
@token_required
def register_task():
    """Registra una nueva tarea."""
    try:
        data = request.get_json()
        logger.info(f"Register task request: {data}")
        
        required_fields = ['name', 'description', 'created_at', 'dead_line', 'status', 'is_alive', 'created_by']
        if not all(field in data for field in required_fields):
            logger.warning("Missing required fields in register task")
            return jsonify({"message": "Todos los campos son requeridos", "status": "error"}), 400
        
        name = data['name']
        description = data['description']
        created_at = data['created_at']
        dead_line = data['dead_line']
        status = data['status']
        is_alive = data['is_alive']
        created_by = data['created_by']
        
        if not validate_date(created_at) or not validate_date(dead_line):
            logger.warning("Invalid date format")
            return jsonify({
                "statusCode": 400,
                "intData": {
                    "message": "Invalid date format (YYYY-MM-DD)",
                    "data": None
                }
            })
        
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            
            cursor.execute(
                """INSERT INTO tasks (name, description, created_at, dead_line, status, is_alive, created_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (name, description, created_at, dead_line, status, is_alive, created_by)
            )
            conn.commit()
            conn.close()
            
            logger.info(f"Task registered successfully: {name}")
            return jsonify({
                "statusCode": 201,
                "intData": {
                    "message": "Task registered successfully",
                    "data": None
                }
            })
        
        except sqlite3.Error as e:
            logger.error(f"Database error in register_task: {str(e)}")
            return jsonify({
                "statusCode": 500,
                "intData": {
                    "message": f"Database error: {str(e)}",
                    "data": None
                }
            })
    except Exception as e:
        logger.error(f"Unexpected error in register_task: {str(e)}")
        return jsonify({
            "statusCode": 500,
            "intData": {
                "message": "Internal server error",
                "data": None
            }
        })

# ===================== Ruta para deshabilitar tareas =====================

@app.route('/tasks/<int:task_id>/disable', methods=['PUT'])
@token_required
def disable_task(task_id):
    """Deshabilita una tarea."""
    try:
        logger.info(f"Disabling task with ID: {task_id}")
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE tasks SET is_alive = 0 WHERE id = ?", (task_id,))
        conn.commit()
        
        if cursor.rowcount == 0:
            conn.close()
            logger.warning(f"Task not found for disable: {task_id}")
            return jsonify({
                "statusCode": 404,
                "intData": {
                    "message": "Task not found",
                    "data": None
                }
            })
        
        conn.close()
        logger.info(f"Task disabled successfully: {task_id}")
        return jsonify({
            "statusCode": 200,
            "intData": {
                "message": "Task disabled successfully",
                "data": None
            }
        })
    except sqlite3.Error as e:
        logger.error(f"Database error in disable_task: {str(e)}")
        return jsonify({
            "statusCode": 500,
            "intData": {
                "message": f"Database error: {str(e)}",
                "data": None
            }
        })

# ===================== Ruta para habilitar tareas =====================

@app.route('/tasks/<int:task_id>/enable', methods=['PUT'])
@token_required
def enable_task(task_id):
    """Habilita una tarea."""
    try:
        logger.info(f"Enabling task with ID: {task_id}")
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE tasks SET is_alive = 1 WHERE id = ?", (task_id,))
        conn.commit()
        
        if cursor.rowcount == 0:
            conn.close()
            logger.warning(f"Task not found for enable: {task_id}")
            return jsonify({
                "statusCode": 404,
                "intData": {
                    "message": "Task not found",
                    "data": None
                }
            })
        
        conn.close()
        logger.info(f"Task enabled successfully: {task_id}")
        return jsonify({
            "statusCode": 200,
            "intData": {
                "message": "Task enabled successfully",
                "data": None
            }
        })
    except sqlite3.Error as e:
        logger.error(f"Database error in enable_task: {str(e)}")
        return jsonify({
            "statusCode": 500,
            "intData": {
                "message": f"Database error: {str(e)}",
                "data": None
            }
        })

# ===================== Ruta para editar tareas =====================

@app.route('/tasks/<int:task_id>', methods=['PUT'])
@token_required
def edit_task(task_id):
    """Edita información de una tarea."""
    try:
        data = request.get_json()
        logger.info(f"Edit task request for ID {task_id}: {data}")
        
        required_fields = ['name', 'description', 'created_at', 'dead_line', 'status', 'is_alive', 'created_by']
        if not all(field in data for field in required_fields):
            logger.warning("Missing required fields in edit task")
            return jsonify({
                "statusCode": 400,
                "intData": {
                    "message": "All fields are required",
                    "data": None
                }
            })
        
        name = data['name']
        description = data['description']
        created_at = data['created_at']
        dead_line = data['dead_line']
        status = data['status']
        is_alive = data['is_alive']
        created_by = data['created_by']
        
        if not validate_date(created_at) or not validate_date(dead_line):
            logger.warning("Invalid date format in edit task")
            return jsonify({
                "statusCode": 400,
                "intData": {
                    "message": "Invalid date format (YYYY-MM-DD)",
                    "data": None
                }
            })
        
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            
            cursor.execute(
                """UPDATE tasks SET name = ?, description = ?, created_at = ?, dead_line = ?, status = ?, 
                   is_alive = ?, created_by = ? WHERE id = ?""",
                (name, description, created_at, dead_line, status, is_alive, created_by, task_id)
            )
            conn.commit()
            
            if cursor.rowcount == 0:
                conn.close()
                logger.warning(f"Task not found for edit: {task_id}")
                return jsonify({
                    "statusCode": 404,
                    "intData": {
                        "message": "Task not found",
                        "data": None
                    }
                })
            
            conn.close()
            logger.info(f"Task edited successfully: {task_id}")
            return jsonify({
                "statusCode": 200,
                "intData": {
                    "message": "Task edited successfully",
                    "data": None
                }
            })
        except sqlite3.Error as e:
            logger.error(f"Database error in edit_task: {str(e)}")
            return jsonify({
                "statusCode": 500,
                "intData": {
                    "message": f"Database error: {str(e)}",
                    "data": None
                }
            })
    except Exception as e:
        logger.error(f"Unexpected error in edit_task: {str(e)}")
        return jsonify({
            "statusCode": 500,
            "intData": {
                "message": "Internal server error",
                "data": None
            }
        })

if __name__ == '__main__':
    logger.info("Starting Task Service on port 5003")
    init_db()
    app.run(port=5003, debug=True)