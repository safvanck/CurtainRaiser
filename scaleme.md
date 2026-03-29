# Scaling "Curtain Raiser" for Production

The current architecture is perfect for local Wi-Fi networks, presentations, and audiences up to around ~100-200 concurrent users. However, if you are expecting **1,000+ requests per second** (a massive virtual event), the current app will hit bottlenecks.

Here is the comprehensive guide to upgrading this application for high-traffic production environments.

## 1. Identifying the Bottlenecks
Currently, the app relies on:
1. **A single Uvicorn process:** Cannot fully utilize modern multi-core server CPUs.
2. **In-memory WebSocket Array:** If we spin up multiple Uvicorn workers, Worker A won't know about connections on Worker B. Broadcasting a counter update would only reach a fraction of the users.
3. **SQLite Database:** High concurrent write operations (1,000+ increments/sec) will inevitably cause database locking (`database is locked` errors).

---

## 2. Infrastructure & Application Enhancements

### A. Switch to Redis for State & Pub/Sub
Redis is an in-memory database built specifically to handle tens of thousands of atomic operations per second.

*   **Atomic Increments:** Replace the `SQLite` counter with a Redis `INCR click_count` command, completely bypassing disk write latency issues.
*   **Pub/Sub for WebSockets:** To correctly broadcast messages across multiple Uvicorn workers, every worker must subscribe to a Redis channel. When a user taps, the server sends an `INCR` to Redis and publishes an event. All workers instantly catch the event from Redis and broadcast it down to their specific locally connected WebSocket clients.
*   *Library recommendation: `redis.asyncio`.*

### B. Run Multiple Workers (Gunicorn)
Use Gunicorn as a process manager to spin up multiple Uvicorn worker threads. This maximizes your CPU compute potential.
```bash
gunicorn main:app -w 4 -k uvicorn.workers.UvicornWorker
```
*(The rule of thumb for workers is `(2 * CPU Cores) + 1`).*

### C. Reverse Proxy (Nginx)
Never expose Uvicorn directly to the internet in a production environment. 
Nginx will:
1. Handle SSL/TLS Termination (HTTPS).
2. Serve static files (`style.css`, `main.js`) directly from memory, completely bypassing Python and drastically reducing system load.
3. Load balance evenly among your Gunicorn workers and gracefully handle WebSocket `Connection Upgrade` headers.

### D. Use a Content Delivery Network (CDN)
Offload as much traffic as possible so the Python server only deals with WebSockets.
- Put **Cloudflare** in front of your DNS.
- Cache the HTML files (`index.html`, `participate.html`) globally. You do not need to generate them purely dynamically.
- Only the `/ws` WebSocket requests and the `/reset` API will bypass the CDN caching layer to hit your actual server cluster.

---

## 3. Recommended Systems Architecture

```mermaid
graph TD
    A[Audience Phones] -->|Edge Network| B[Cloudflare CDN]
    B -->|Cached HTML/CSS/JS Assets| A
    B -.->|WebSocket Upgrade WSS://| C[Nginx Load Balancer / Reverse Proxy]
    C -->|Proxy Pass| D(Uvicorn Worker 1)
    C -->|Proxy Pass| E(Uvicorn Worker 2)
    C -->|Proxy Pass| F(Uvicorn Worker N)
    
    D <-.Pub/Sub Events.-> G[(Redis Server)]
    E <-.Pub/Sub Events.-> G
    F <-.Pub/Sub Events.-> G
    
    G -. Automated DB Snapshot .-> H[(Disk / Persistent Volume)]
```

---

## 4. Frontend Optimization (Network Debouncing)
If 10,000 people tap the button 5 times a second, that generates 50,000 WebSocket messages hitting your server instantly. You don't need that extreme granularity dragging down your network.

**Implement Batching/Debouncing on the Client:**
Modify `participate.js` so that if a user rapid-fires taps, the browser groups them and sends a single payload every 400 milliseconds.
```javascript
// Example modification:
let tapBuffer = 0;

function handleTap() {
    tapBuffer++;
}

// Send background pulses
setInterval(() => {
    if (tapBuffer > 0 && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: "tap", amount: tapBuffer }));
        tapBuffer = 0;
    }
}, 400); // 400ms buffer reduces individual client noise by 80%
```
This dramatically throttles network chatter upstream while keeping the UI feeling instant and satisfying downstream.
