# Curtain Raiser

A highly interactive, visually stunning "Collective Inauguration" web application. Think of it as a digital ribbon-cutting ceremony.

Audience members visit an interaction page to tap a "Raise the curtain" button. Every tap from every user universally contributes to a global progress counter. The Main display visualizes this effort in real-time, culminating in a grand finale animation when the threshold is reached.

## Features
- **Real-time Synchronization:** Built with WebSockets, audience taps instantly update the main dashboard without page refreshes.
- **Persistent State:** Uses SQLite to ensure that if the server goes down, the progress doesn't.
- **Gorgeous UI/UX:** Styled with Tailwind CSS and animated using GSAP for a premium, futuristic feel. Active glow effects, lens flares, and interactive tactile haptic feedback.
- **Security:** Built-in safeguards to prevent audience members from unexpectedly resetting the progress counter.

## Tech Stack
- Backend: Python, FastAPI, Uvicorn, WebSockets, SQLite
- Frontend: HTML5, Tailwind CSS V3, Vanilla JS, GSAP (GreenSock)

## Getting Started Locally

1. **Install Dependencies:**
   Make sure you have Python 3.8+ installed.
   ```bash
   pip install -r requirements.txt
   ```

2. **Generate Tailwind CSS (Optional):**
   The static CSS is already compiled and production-ready in the `static/css/` directory. However, if you add new Tailwind utility classes to the HTML, you can recompile the styles with:
   ```bash
   npm install
   npx tailwindcss -i ./static/css/input.css -o ./static/css/style.css --watch
   ```

3. **Run the Server:**
   ```bash
   python main.py
   ```
   *The server will start on `http://0.0.0.0:8000`.*

4. **Access the Pages:**
   - **Main Dashboard (Host Screen):** `http://localhost:8000`
   - **Audience Page (Participant Screen):** Look up your local IPv4 address (e.g., `192.168.1.X`) and visit it on a mobile device: `http://192.168.1.X:8000/participate`

## How to Reset
To easily wipe the global counter back to 0 without stopping the server, open this specially secured link in your browser on the host machine:
[http://localhost:8000/reset](http://localhost:8000/reset)

*(Note: If anyone tries to access this link from a mobile device or outside computer, they will be blocked with a 403 Forbidden Error).*
