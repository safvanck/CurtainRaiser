import sqlite3
import json
import logging
from typing import List
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect, HTTPException, status
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import os

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Curtain Raiser App")

# Create templates and static directories if they don't exist
os.makedirs("templates", exist_ok=True)
os.makedirs("static/css", exist_ok=True)
os.makedirs("static/js", exist_ok=True)

# Mount static files and templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# Threshold goal
THRESHOLD = 20
DB_FILE = "curtain.db"

def init_db():
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS progress (
            id INTEGER PRIMARY KEY,
            click_count INTEGER NOT NULL DEFAULT 0
        )
    ''')
    # Ensure there's exactly one row
    cursor.execute('SELECT COUNT(*) FROM progress')
    if cursor.fetchone()[0] == 0:
        cursor.execute('INSERT INTO progress (id, click_count) VALUES (1, 0)')
    conn.commit()
    conn.close()

def get_click_count() -> int:
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    cursor.execute('SELECT click_count FROM progress WHERE id = 1')
    result = cursor.fetchone()
    conn.close()
    return result[0] if result else 0

def increment_click_count() -> int:
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    cursor.execute('UPDATE progress SET click_count = click_count + 1 WHERE id = 1')
    conn.commit()
    cursor.execute('SELECT click_count FROM progress WHERE id = 1')
    result = cursor.fetchone()
    return result[0] if result else 0

def reset_click_count() -> int:
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    cursor.execute('UPDATE progress SET click_count = 0 WHERE id = 1')
    conn.commit()
    conn.close()
    return 0

# Initialize Database on startup
init_db()

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        # Send current progress to the new connection
        current_count = get_click_count()
        await self.send_personal_message({
            "type": "init", 
            "count": current_count, 
            "threshold": THRESHOLD,
            "reached": current_count >= THRESHOLD
        }, websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def send_personal_message(self, message: dict, websocket: WebSocket):
        try:
            await websocket.send_json(message)
        except Exception as e:
            logger.error(f"Error sending local message: {e}")

    async def broadcast(self, message: dict):
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.error(f"Error broadcasting message: {e}")
                self.disconnect(connection)
                
manager = ConnectionManager()

@app.get("/", response_class=HTMLResponse)
async def read_dashboard(request: Request):
    return templates.TemplateResponse(request=request, name="index.html", context={"threshold": THRESHOLD})

@app.get("/participate", response_class=HTMLResponse)
async def read_participate(request: Request):
    return templates.TemplateResponse(request=request, name="participate.html", context={"threshold": THRESHOLD})

@app.get("/reset")
async def reset_dashboard(request: Request):
    # Check X-Forwarded-For if behind a proxy
    client_ip = request.headers.get("X-Forwarded-For")
    if client_ip:
        client_ip = client_ip.split(",")[0].strip()
    else:
        client_ip = request.client.host

    allowed_ips = ["127.0.0.1", "::1", "localhost"]
    
    if client_ip not in allowed_ips:
        logger.warning(f"Unauthorized reset attempt from IP: {client_ip}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Reset action is restricted to the host machine."
        )

    reset_click_count()
    await manager.broadcast({"type": "reset"})
    return {"message": "Reset successful"}

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                if msg.get("action") == "tap":
                    current_count = get_click_count()
                    if current_count < THRESHOLD:
                        new_count = increment_click_count()
                        is_reached = new_count >= THRESHOLD
                        
                        # Broadcast tap event
                        await manager.broadcast({
                            "type": "update",
                            "count": new_count,
                            "threshold": THRESHOLD,
                            "reached": is_reached
                        })
                    else:
                        # Goal already reached, just notify current state
                        await manager.send_personal_message({
                            "type": "update",
                            "count": current_count,
                            "threshold": THRESHOLD,
                            "reached": True
                        }, websocket)
            except json.JSONDecodeError:
                logger.warning("Invalid JSON received from WebSocket.")
    except WebSocketDisconnect:
        manager.disconnect(websocket)
        logger.info("Client disconnected.")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
