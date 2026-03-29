// Ensure WebSocket URL matches the current host
const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
const wsUrl = `${protocol}//${window.location.host}/ws`;

let ws;
const statusIndicator = document.getElementById("status-indicator");
const statusText = document.getElementById("status-text");

// Visual Elements
const progressRing = document.getElementById("progress-ring");
const percentageDisplay = document.getElementById("percentage-display");
const countDisplay = document.getElementById("count-display");
const glowCore = document.getElementById("glow-core");

const finaleScreen = document.getElementById("finale-screen");
const finaleText = document.getElementById("finale-text");
const sparklesContainer = document.getElementById("sparkles-container");

// The dash array circumference = 2 * PI * r = 2 * 3.14159 * 110 = 691.15
const circumference = 691;
progressRing.style.strokeDasharray = `${circumference} ${circumference}`;

let isFinaleTriggered = false;

function setProgress(count, max) {
    // Ensure we don't exceed max visually
    const currentCount = Math.min(count, max);
    const percent = max > 0 ? (currentCount / max) : 0;
    const offset = circumference - percent * circumference;
    
    // Update SVG stroke dash offset
    progressRing.style.strokeDashoffset = offset;
    
    // Update Text
    const percentInt = Math.round(percent * 100);
    percentageDisplay.textContent = `${percentInt}%`;
    countDisplay.textContent = currentCount;
    
    // Intensify center glow based on progress
    glowCore.style.opacity = Math.max(0.1, percent * 0.7);
    glowCore.style.transform = `scale(${1 + percent * 0.3})`;
    
    // Add a slight pop animation on increment
    gsap.fromTo(percentageDisplay, { scale: 1.2 }, { scale: 1, duration: 0.3, ease: "back.out(1.5)" });
}

function triggerFinale() {
    if (isFinaleTriggered) return;
    isFinaleTriggered = true;
    
    // Ensure progress circle is filled visually
    progressRing.style.strokeDashoffset = 0;
    percentageDisplay.textContent = `100%`;
    countDisplay.textContent = THRESHOLD;

    // GSAP Finale Sequence
    const tl = gsap.timeline();
    
    tl.to("#main-container", {
        scale: 0.9,
        opacity: 0,
        filter: "blur(20px)",
        duration: 1.5,
        ease: "power2.inOut"
    })
    .to(finaleScreen, {
        opacity: 1,
        scale: 1,
        duration: 0.1,
        pointerEvents: "auto"
    })
    .to("#lens-flare", {
        scale: 3,
        opacity: 0,
        duration: 2,
        ease: "power3.out"
    })
    .to(finaleText, {
        scale: 1,
        opacity: 1,
        duration: 1.5,
        ease: "elastic.out(1, 0.5)"
    }, "-=1.5");

    // Generate Sparkles
    for (let i = 0; i < 80; i++) {
        setTimeout(createSparkle, Math.random() * 500); // Stagger generation
    }
}

function createSparkle() {
    const sparkle = document.createElement("div");
    sparkle.classList.add("sparkle");
    
    // Random position from center
    sparkle.style.left = '50%';
    sparkle.style.top = '50%';
    
    // Assign random colors
    const colors = ['#06b6d4', '#8b5cf6', '#ffffff', '#3b82f6'];
    sparkle.style.color = colors[Math.floor(Math.random() * colors.length)];
    
    sparklesContainer.appendChild(sparkle);
    
    const angle = Math.random() * Math.PI * 2;
    const radius = 300 + Math.random() * 600; // Explode outwards
    const destX = Math.cos(angle) * radius;
    const destY = Math.sin(angle) * radius;
    
    gsap.to(sparkle, {
        x: destX,
        y: destY,
        opacity: 0,
        scale: Math.random() * 2,
        duration: 1.5 + Math.random() * 2.5,
        ease: "power3.out",
        onComplete: () => {
            sparkle.remove();
        }
    });
}

function initWebSocket() {
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        statusIndicator.classList.replace("bg-red-500", "bg-green-500");
        statusIndicator.classList.replace("bg-gray-500", "bg-green-500");
        statusIndicator.classList.add("shadow-[0_0_8px_rgba(34,197,94,0.8)]");
        statusText.textContent = "System Online";
        statusText.classList.replace("text-red-400", "text-green-400");
        statusText.classList.replace("text-gray-500", "text-green-400");
    };

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log("WS Data:", data);
        
        if (data.type === "reset") {
            window.location.reload();
            return;
        }
        
        if (data.type === "init" || data.type === "update") {
            if (!isFinaleTriggered) {
                setProgress(data.count, data.threshold);
            }
            
            if (data.reached) {
                triggerFinale();
            }
        }
    };

    ws.onclose = () => {
        statusIndicator.classList.replace("bg-green-500", "bg-red-500");
        statusIndicator.classList.remove("shadow-[0_0_8px_rgba(34,197,94,0.8)]");
        statusIndicator.classList.add("shadow-[0_0_8px_rgba(239,68,68,0.8)]");
        statusText.textContent = "Connection Lost. Retrying...";
        statusText.classList.replace("text-green-400", "text-red-400");
        
        // Try to reconnect
        setTimeout(initWebSocket, 3000);
    };
    
    ws.onerror = (err) => {
        console.error("WS Error:", err);
    };
}

// Initial state reset
progressRing.style.strokeDashoffset = circumference;
initWebSocket();
