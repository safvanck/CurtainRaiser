const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
const wsUrl = `${protocol}//${window.location.host}/ws`;

let ws;
const btnComponent = document.getElementById("tap-btn");
const rippleContainer = document.getElementById("ripple-container");
const localCountDisplay = document.getElementById("local-count");
const localProgressBar = document.getElementById("local-progress-bar");
const networkStatus = document.getElementById("network-status");
const successOverlay = document.getElementById("success-overlay");

let hasReached = false;

// Haptic feedback if supported
function triggerHaptic() {
    if (navigator.vibrate) {
        navigator.vibrate(50); // 50ms pulse
    }
}

function createRipple() {
    const ripple = document.createElement("div");
    
    // A glowing ring element
    ripple.className = "absolute rounded-full border-2 border-cyan-400 pointer-events-none opacity-50 drop-shadow-[0_0_15px_rgba(34,211,238,1)]";
    
    // Place at center
    ripple.style.width = '250px';
    ripple.style.height = '250px';
    
    rippleContainer.appendChild(ripple);
    
    // GSAP Animation
    gsap.fromTo(ripple, {
        scale: 1,
        opacity: 0.8
    }, {
        scale: 3,
        opacity: 0,
        duration: 1,
        ease: "power2.out",
        onComplete: () => ripple.remove()
    });
}

function handleTap(e) {
    if (hasReached) return;
    
    // Haptic
    triggerHaptic();
    
    // Visual ripple effect
    createRipple();
    
    // Animate button slight tilt/pop
    gsap.fromTo(btnComponent, 
        { scale: 0.92 }, 
        { scale: 1, duration: 0.4, ease: "elastic.out(1, 0.4)" }
    );
    
    // Send to server
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: "tap" }));
    }
}

// Bind Events (both mousedown and touchstart for responsiveness)
let touchEventTriggered = false;

btnComponent.addEventListener('touchstart', (e) => {
    e.preventDefault(); // Prevents default behavior like scrolling or double-tap zoom
    touchEventTriggered = true;
    handleTap(e);
}, {passive: false});

btnComponent.addEventListener('mousedown', (e) => {
    if (!touchEventTriggered) {
        handleTap(e);
    }
    // reset flag after small delay incase of mixed events
    setTimeout(() => touchEventTriggered = false, 100);
});

function updateLocalStatus(count, max) {
    const currentCount = Math.min(count, max);
    localCountDisplay.textContent = currentCount;
    
    const percent = max > 0 ? (currentCount / max) * 100 : 0;
    localProgressBar.style.width = `${percent}%`;
    
    // Number pop animation
    gsap.fromTo(localCountDisplay, { scale: 1.5, color: '#ffffff' }, { scale: 1, color: '#22d3ee', duration: 0.4, ease: "back.out(2)" });
}

function showSuccessState() {
    hasReached = true;
    
    // Disable button visually
    btnComponent.classList.add('opacity-50', 'pointer-events-none');
    
    // Fade in overlay
    successOverlay.style.pointerEvents = "auto";
    gsap.to(successOverlay, {
        opacity: 1,
        duration: 1,
        ease: "power2.inOut"
    });
}

function initWebSocket() {
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        networkStatus.classList.replace("bg-red-500", "bg-green-500");
        networkStatus.classList.replace("shadow-[0_0_8px_rgba(239,68,68,0.8)]", "shadow-[0_0_8px_rgba(34,197,94,0.8)]");
    };

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (data.type === "reset") {
            window.location.reload();
            return;
        }
        
        if (data.type === "init" || data.type === "update") {
            updateLocalStatus(data.count, data.threshold);
            
            if (data.reached && !hasReached) {
                showSuccessState();
            }
        }
    };

    ws.onclose = () => {
        networkStatus.classList.replace("bg-green-500", "bg-red-500");
        networkStatus.classList.replace("shadow-[0_0_8px_rgba(34,197,94,0.8)]", "shadow-[0_0_8px_rgba(239,68,68,0.8)]");
        
        setTimeout(initWebSocket, 3000);
    };
}

initWebSocket();
