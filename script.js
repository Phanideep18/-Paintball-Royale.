/**
 * Paintball Royale - Kid Edition
 * A top-down 2D battle royale game.
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const minimapCanvas = document.getElementById('minimap');
const mctx = minimapCanvas.getContext('2d');
const healthBar = document.getElementById('health-bar');
const aliveCountText = document.getElementById('alive-count');
const killCountText = document.getElementById('kill-count');
const timerText = document.getElementById('timer');
const weaponNameText = document.getElementById('weapon-name');
const armorValText = document.getElementById('armor-val');
const killFeed = document.getElementById('kill-feed');
const startScreen = document.getElementById('start-screen');
const startButton = document.getElementById('start-button');
const victoryScreen = document.getElementById('victory-screen');
const victoryStats = document.getElementById('victory-stats');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');

// --- Audio System ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(freq, type, duration, vol = 0.1) {
    if (!gameState.isStarted) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

const SOUNDS = {
    shoot: () => playSound(150 + Math.random() * 50, 'sine', 0.1, 0.05),
    hit: () => playSound(100, 'square', 0.1, 0.03),
    loot: () => {
        playSound(400, 'triangle', 0.1, 0.05);
        setTimeout(() => playSound(600, 'triangle', 0.1, 0.05), 50);
    },
    eliminated: () => playSound(80, 'sawtooth', 0.4, 0.1),
    victory: () => {
        playSound(523.25, 'sine', 0.5, 0.1);
        setTimeout(() => playSound(659.25, 'sine', 0.5, 0.1), 150);
        setTimeout(() => playSound(783.99, 'sine', 0.5, 0.1), 300);
        setTimeout(() => playSound(1046.50, 'sine', 1.0, 0.1), 450);
    }
};

// Game Configuration
const CONFIG = {
    MAP_SIZE: 5000,
    PLAYER_SPEED: 7,
    PLAYER_RADIUS: 25,
    BOT_COUNT: 50,
    BOT_SPEED: 4,
    BULLET_SPEED: 18,
    BULLET_RADIUS: 6,
    FIRE_RATE: 250, 
    ZONE_SHRINK_RATE: 0.35,
    INITIAL_ZONE_RADIUS: 4800,
    OBSTACLE_COUNT: 80,
    DECO_COUNT: 150,
    LOOT_COUNT: 80,
    AIRDROP_INTERVAL: 45000, // 45 seconds
    COLORS: ['#e74c3c', '#3498db', '#f1c40f', '#9b59b6', '#1abc9c', '#e67e22'],
    BOT_NAMES: ['NoobMaster69', 'Shadow', 'Ghost', 'X-Ray', 'Ninja', 'Rogue', 'Titan', 'Viper', 'Wolf', 'Rex', 'Storm', 'Blaze', 'Frost', 'Ironman', 'Batman', 'Creeper', 'Alex', 'Steve', 'ProPlayer', 'Winner', 'Ace', 'Joker', 'King', 'Queen', 'Dragon', 'Phoenix', 'Slayer', 'Hunter', 'Reaper', 'Sniper', 'Alpha', 'Omega', 'Zero', 'One', 'Neon', 'Vortex', 'Pulse', 'Spark', 'Flash', 'Zoom', 'Bolt', 'Dash', 'Swift', 'Quick', 'Fast', 'Turbo', 'Max', 'Ultra', 'Giga', 'Mega'],
    WEAPONS: {
        'Blaster': { fireRate: 300, damage: 25, spread: 0, color: '#f1c40f' },
        'Rapid Blaster': { fireRate: 120, damage: 12, spread: 0.1, color: '#e67e22' },
        'Shotgun': { fireRate: 900, damage: 15, spread: 0.3, pellets: 5, color: '#9b59b6' },
        'Sniper': { fireRate: 1500, damage: 90, spread: 0, speed: 35, color: '#34495e' },
        'Super Blaster': { fireRate: 80, damage: 20, spread: 0.05, color: '#ff0000', special: true }
    }
};

// Game State
let gameState = {
    player: null,
    bots: [],
    bullets: [],
    particles: [],
    obstacles: [],
    decorations: [],
    loot: [],
    airdrops: [],
    zone: {
        x: CONFIG.MAP_SIZE / 2,
        y: CONFIG.MAP_SIZE / 2,
        radius: CONFIG.INITIAL_ZONE_RADIUS
    },
    keys: {},
    mouse: { x: 0, y: 0, pressed: false, rightPressed: false },
    isGameOver: false,
    isStarted: false,
    startTime: 0,
    matchTime: 0,
    kills: 0,
    lastAirdrop: 0,
    camera: { x: 0, y: 0 }
};

// --- Classes ---

class Obstacle {
    constructor(x, y, w, h) {
        this.x = x; this.y = y; this.w = w; this.h = h;
        this.color = '#7f8c8d';
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x - gameState.camera.x, this.y - gameState.camera.y, this.w, this.h);
        ctx.strokeStyle = '#2c3e50'; ctx.lineWidth = 2;
        ctx.strokeRect(this.x - gameState.camera.x, this.y - gameState.camera.y, this.w, this.h);
    }
}

class Decoration {
    constructor(x, y, type) {
        this.x = x; this.y = y; this.type = type;
        this.size = 20 + Math.random() * 30;
    }
    draw() {
        ctx.save();
        ctx.translate(this.x - gameState.camera.x, this.y - gameState.camera.y);
        if (this.type === 'grass') {
            ctx.fillStyle = '#27ae60'; ctx.beginPath(); ctx.moveTo(-this.size/2, 0); ctx.lineTo(0, -this.size); ctx.lineTo(this.size/2, 0); ctx.fill();
        } else {
            ctx.fillStyle = '#1e8449'; ctx.beginPath(); ctx.arc(0, -this.size, this.size, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#5d4037'; ctx.fillRect(-5, -5, 10, 10);
        }
        ctx.restore();
    }
}

class Loot {
    constructor(x, y, type) {
        this.x = x; this.y = y; this.type = type; // 'health', 'weapon', 'armor'
        this.weaponType = type === 'weapon' ? Object.keys(CONFIG.WEAPONS).filter(w => !CONFIG.WEAPONS[w].special)[Math.floor(Math.random() * 4)] : null;
        this.radius = 20;
        this.color = type === 'health' ? '#2ecc71' : (type === 'armor' ? '#3498db' : '#f1c40f');
    }
    draw() {
        ctx.save();
        ctx.translate(this.x - gameState.camera.x, this.y - gameState.camera.y);
        ctx.fillStyle = this.color; ctx.beginPath();
        if (this.type === 'health') { ctx.rect(-15, -5, 30, 10); ctx.rect(-5, -15, 10, 30); }
        else if (this.type === 'armor') { ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.rect(-10, -5, 20, 15); }
        else { ctx.rotate(Math.PI / 4); ctx.fillRect(-12, -12, 24, 24); }
        ctx.fill(); ctx.restore();
    }
}

class Airdrop {
    constructor(x, y) {
        this.x = x; this.y = y;
        this.radius = 40;
        this.isLanded = false;
        this.altitude = 1000;
    }
    update() {
        if (!this.isLanded) {
            this.altitude -= 5;
            if (this.altitude <= 0) { this.altitude = 0; this.isLanded = true; }
        }
    }
    draw() {
        const drawX = this.x - gameState.camera.x;
        const drawY = this.y - gameState.camera.y;
        
        ctx.save();
        if (!this.isLanded) {
            // Parachute
            ctx.strokeStyle = 'white'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(drawX - 30, drawY - this.altitude - 40); ctx.lineTo(drawX - 20, drawY - this.altitude);
            ctx.moveTo(drawX + 30, drawY - this.altitude - 40); ctx.lineTo(drawX + 20, drawY - this.altitude); ctx.stroke();
            ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.arc(drawX, drawY - this.altitude - 50, 40, Math.PI, 0); ctx.fill();
        }
        
        // Crate
        ctx.fillStyle = '#c0392b'; ctx.fillRect(drawX - 20, drawY - this.altitude - 20, 40, 40);
        ctx.strokeStyle = '#f1c40f'; ctx.lineWidth = 4; ctx.strokeRect(drawX - 20, drawY - this.altitude - 20, 40, 40);
        
        // Red smoke signal
        if (this.isLanded) {
            ctx.fillStyle = 'rgba(231, 76, 60, 0.4)';
            for (let i = 0; i < 3; i++) {
                ctx.beginPath(); ctx.arc(drawX, drawY - 30 - (Date.now()/50 + i*20)%50, 15 - i*3, 0, Math.PI*2); ctx.fill();
            }
        }
        ctx.restore();
    }
}

class Entity {
    constructor(x, y, radius, color, name) {
        this.x = x; this.y = y; this.radius = radius; this.color = color;
        this.name = name; this.hp = 100; this.armor = 0; this.angle = 0; this.isDead = false;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x - gameState.camera.x, this.y - gameState.camera.y);
        ctx.fillStyle = 'white'; ctx.font = '12px Arial'; ctx.textAlign = 'center'; ctx.fillText(this.name, 0, -this.radius - 10);

        ctx.rotate(this.angle);
        
        // Armor glow
        if (this.armor > 0) {
            ctx.strokeStyle = `rgba(52, 152, 219, ${this.armor/100})`; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(0, 0, this.radius + 4, 0, Math.PI * 2); ctx.stroke();
        }

        ctx.beginPath(); ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color; ctx.fill();
        ctx.strokeStyle = 'white'; ctx.lineWidth = 3; ctx.stroke();

        ctx.fillStyle = 'white';
        ctx.beginPath(); ctx.arc(12, -8, 5, 0, Math.PI * 2); ctx.arc(12, 8, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'black';
        ctx.beginPath(); ctx.arc(14, -8, 2, 0, Math.PI * 2); ctx.arc(14, 8, 2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    takeDamage(amount, attackerName) {
        if (this.isDead) return;
        
        let actualDamage = amount;
        if (this.armor > 0) {
            const blocked = amount * 0.5; // Armor blocks 50%
            const armorLoss = Math.min(this.armor, blocked);
            this.armor -= armorLoss;
            actualDamage = amount - armorLoss;
        }

        this.hp -= actualDamage;
        if (this.hp <= 0) {
            this.hp = 0; this.isDead = true;
            createExplosion(this.x, this.y, this.color);
            pushKillMessage(attackerName, this.name);
            if (attackerName === 'YOU') { gameState.kills++; killCountText.innerText = gameState.kills; }
            if (this.name === 'YOU') SOUNDS.eliminated();
        }
    }

    handleObstacleCollision(oldX, oldY) {
        for (const obs of gameState.obstacles) {
            if (this.x + this.radius > obs.x && this.x - this.radius < obs.x + obs.w &&
                this.y + this.radius > obs.y && this.y - this.radius < obs.y + obs.h) {
                this.x = oldX; this.y = oldY; return true;
            }
        }
        return false;
    }
}

class Player extends Entity {
    constructor(x, y) {
        super(x, y, CONFIG.PLAYER_RADIUS, '#2ecc71', 'YOU');
        this.lastFired = 0; this.vx = 0; this.vy = 0;
        this.friction = 0.85; this.accel = 1.2;
        this.weapon = 'Blaster';
    }

    update() {
        const oldX = this.x; const oldY = this.y;
        let ax = 0; let ay = 0;
        if (gameState.keys['w']) ay -= 1; if (gameState.keys['s']) ay += 1;
        if (gameState.keys['a']) ax -= 1; if (gameState.keys['d']) ax += 1;

        if (ax !== 0 || ay !== 0) {
            const length = Math.sqrt(ax * ax + ay * ay);
            const moveAccel = gameState.mouse.rightPressed ? this.accel * 0.5 : this.accel;
            this.vx += (ax / length) * moveAccel; this.vy += (ay / length) * moveAccel;
        }

        this.x += this.vx; this.y += this.vy;
        this.vx *= this.friction; this.vy *= this.friction;
        this.x = Math.max(this.radius, Math.min(CONFIG.MAP_SIZE - this.radius, this.x));
        this.y = Math.max(this.radius, Math.min(CONFIG.MAP_SIZE - this.radius, this.y));
        this.handleObstacleCollision(oldX, oldY);

        gameState.loot = gameState.loot.filter(item => {
            if (Math.hypot(this.x - item.x, this.y - item.y) < this.radius + 20) {
                if (item.type === 'health') this.hp = Math.min(100, this.hp + 40);
                else if (item.type === 'armor') this.armor = Math.min(100, this.armor + 50);
                else { this.weapon = item.weaponType; weaponNameText.innerText = this.weapon; }
                SOUNDS.loot(); return false;
            }
            return true;
        });
        
        gameState.airdrops = gameState.airdrops.filter(drop => {
            if (drop.isLanded && Math.hypot(this.x - drop.x, this.y - drop.y) < this.radius + 30) {
                this.weapon = 'Super Blaster'; weaponNameText.innerText = this.weapon;
                this.hp = 100; this.armor = 100;
                SOUNDS.loot(); return false;
            }
            return true;
        });

        const screenX = this.x - gameState.camera.x;
        const screenY = this.y - gameState.camera.y;
        this.angle = Math.atan2(gameState.mouse.y - screenY, gameState.mouse.x - screenX);

        const wConfig = CONFIG.WEAPONS[this.weapon];
        if (gameState.mouse.pressed && Date.now() - this.lastFired > wConfig.fireRate) {
            this.shoot(); this.lastFired = Date.now();
        }

        checkZoneDamage(this);
        healthBar.style.width = `${this.hp}%`;
        armorValText.innerText = Math.round(this.armor);
    }

    shoot() {
        const wConfig = CONFIG.WEAPONS[this.weapon];
        SOUNDS.shoot();
        if (this.weapon === 'Shotgun') {
            for (let i = 0; i < wConfig.pellets; i++) {
                const spread = (Math.random() - 0.5) * wConfig.spread;
                const vx = Math.cos(this.angle + spread) * CONFIG.BULLET_SPEED;
                const vy = Math.sin(this.angle + spread) * CONFIG.BULLET_SPEED;
                gameState.bullets.push(new Bullet(this.x, this.y, vx, vy, wConfig.color, true, this.name, wConfig.damage));
            }
        } else {
            const spread = (Math.random() - 0.5) * wConfig.spread;
            const speed = wConfig.speed || CONFIG.BULLET_SPEED;
            const vx = Math.cos(this.angle + spread) * speed;
            const vy = Math.sin(this.angle + spread) * speed;
            gameState.bullets.push(new Bullet(this.x, this.y, vx, vy, wConfig.color, true, this.name, wConfig.damage));
        }
    }
}

class Bot extends Entity {
    constructor(x, y, name) {
        super(x, y, CONFIG.PLAYER_RADIUS, CONFIG.COLORS[Math.floor(Math.random() * CONFIG.COLORS.length)], name);
        this.targetAngle = Math.random() * Math.PI * 2; this.changeDirTime = 0;
        this.lastFired = 0; this.state = 'WANDER'; this.targetEntity = null; this.weapon = 'Blaster';
    }

    update() {
        const oldX = this.x; const oldY = this.y;
        const distToPlayer = Math.hypot(this.x - gameState.player.x, this.y - gameState.player.y);
        const distFromZoneCenter = Math.hypot(this.x - gameState.zone.x, this.y - gameState.zone.y);

        gameState.loot = gameState.loot.filter(item => {
            if (Math.hypot(this.x - item.x, this.y - item.y) < this.radius + 20) {
                if (item.type === 'health') this.hp = Math.min(100, this.hp + 40);
                else if (item.type === 'armor') this.armor = Math.min(100, this.armor + 50);
                else this.weapon = item.weaponType;
                return false;
            }
            return true;
        });

        if (distFromZoneCenter > gameState.zone.radius * 0.7) this.state = 'FLEE_ZONE';
        else {
            let nearest = gameState.player; let minDist = distToPlayer;
            gameState.bots.forEach(b => {
                if (b === this) return;
                const d = Math.hypot(this.x - b.x, this.y - b.y);
                if (d < minDist) { minDist = d; nearest = b; }
            });
            if (minDist < 800) { this.state = 'ATTACK'; this.targetEntity = nearest; }
            else this.state = 'WANDER';
        }

        if (Date.now() > this.changeDirTime) {
            if (this.state === 'FLEE_ZONE') { this.targetAngle = Math.atan2(gameState.zone.y - this.y, gameState.zone.x - this.x); this.changeDirTime = Date.now() + 500; }
            else if (this.state === 'ATTACK' && this.targetEntity) { this.targetAngle = Math.atan2(this.targetEntity.y - this.y, this.targetEntity.x - this.x) + (Math.random() - 0.5); this.changeDirTime = Date.now() + 1000; }
            else { this.targetAngle = Math.random() * Math.PI * 2; this.changeDirTime = Date.now() + 2000 + Math.random() * 2000; }
        }

        this.angle = this.targetAngle;
        const moveSpeed = this.state === 'WANDER' ? CONFIG.BOT_SPEED * 0.4 : CONFIG.BOT_SPEED;
        this.x += Math.cos(this.angle) * moveSpeed; this.y += Math.sin(this.angle) * moveSpeed;

        if (this.x < this.radius || this.x > CONFIG.MAP_SIZE - this.radius) this.targetAngle = Math.PI - this.targetAngle;
        if (this.y < this.radius || this.y > CONFIG.MAP_SIZE - this.radius) this.targetAngle = -this.targetAngle;
        if (this.handleObstacleCollision(oldX, oldY)) this.targetAngle += Math.PI / 2;

        const wConfig = CONFIG.WEAPONS[this.weapon];
        if (this.state === 'ATTACK' && this.targetEntity && Date.now() - this.lastFired > wConfig.fireRate * 3) {
            this.angle = Math.atan2(this.targetEntity.y - this.y, this.targetEntity.x - this.x);
            this.shoot(); this.lastFired = Date.now();
        }
        checkZoneDamage(this);
    }

    shoot() {
        const wConfig = CONFIG.WEAPONS[this.weapon];
        const vx = Math.cos(this.angle) * CONFIG.BULLET_SPEED;
        const vy = Math.sin(this.angle) * CONFIG.BULLET_SPEED;
        gameState.bullets.push(new Bullet(this.x, this.y, vx, vy, wConfig.color, false, this.name, wConfig.damage));
    }
}

class Bullet {
    constructor(x, y, vx, vy, color, fromPlayer, attackerName, damage) {
        this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.color = color;
        this.radius = CONFIG.BULLET_RADIUS; this.fromPlayer = fromPlayer;
        this.attackerName = attackerName; this.damage = damage; this.life = 120;
    }

    update() {
        this.x += this.vx; this.y += this.vy; this.life--;
        for (const obs of gameState.obstacles) {
            if (this.x > obs.x && this.x < obs.x + obs.w && this.y > obs.y && this.y < obs.y + obs.h) {
                this.life = 0; createExplosion(this.x, this.y, this.color); return;
            }
        }
        if (!this.fromPlayer && Math.hypot(this.x - gameState.player.x, this.y - gameState.player.y) < gameState.player.radius + this.radius) {
            gameState.player.takeDamage(this.damage, this.attackerName); 
            this.life = 0; SOUNDS.hit();
        }
        gameState.bots.forEach(bot => {
            if (bot.name === this.attackerName) return;
            if (Math.hypot(this.x - bot.x, this.y - bot.y) < bot.radius + this.radius) {
                bot.takeDamage(this.damage, this.attackerName); 
                this.life = 0; if (this.fromPlayer) SOUNDS.hit();
            }
        });
    }

    draw() {
        ctx.beginPath(); ctx.arc(this.x - gameState.camera.x, this.y - gameState.camera.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color; ctx.fill();
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x; this.y = y; this.color = color;
        this.vx = (Math.random() - 0.5) * 10; this.vy = (Math.random() - 0.5) * 10;
        this.radius = Math.random() * 5 + 2; this.life = 1.0;
    }
    update() { this.x += this.vx; this.y += this.vy; this.life -= 0.02; }
    draw() {
        ctx.globalAlpha = this.life; ctx.beginPath();
        ctx.arc(this.x - gameState.camera.x, this.y - gameState.camera.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color; ctx.fill(); ctx.globalAlpha = 1.0;
    }
}

// --- Functions ---

function createExplosion(x, y, color) {
    for (let i = 0; i < 15; i++) gameState.particles.push(new Particle(x, y, color));
}

function pushKillMessage(attacker, victim) {
    const msg = document.createElement('div');
    msg.className = 'kill-msg';
    msg.innerHTML = `<span style="color:#e74c3c">${attacker}</span> tagged <span style="color:#3498db">${victim}</span>`;
    killFeed.appendChild(msg);
    setTimeout(() => msg.remove(), 4000);
}

function checkZoneDamage(entity) {
    if (Math.hypot(entity.x - gameState.zone.x, entity.y - gameState.zone.y) > gameState.zone.radius) {
        entity.takeDamage(0.2, 'The Zone');
    }
}

function showVictory() {
    gameState.isGameOver = true;
    victoryStats.innerHTML = `
        Time Survived: ${timerText.innerText}<br>
        Total Tags: ${gameState.kills}<br>
        Final Weapon: ${gameState.player.weapon}
    `;
    victoryScreen.classList.remove('hidden');
    SOUNDS.victory();
}

function drawMinimap() {
    mctx.clearRect(0, 0, 200, 200);
    const scale = 200 / CONFIG.MAP_SIZE;
    mctx.fillStyle = 'rgba(52, 152, 219, 0.3)';
    mctx.beginPath(); mctx.arc(gameState.zone.x * scale, gameState.zone.y * scale, gameState.zone.radius * scale, 0, Math.PI * 2); mctx.fill();
    mctx.fillStyle = '#2ecc71';
    mctx.beginPath(); mctx.arc(gameState.player.x * scale, gameState.player.y * scale, 5, 0, Math.PI * 2); mctx.fill();
    mctx.fillStyle = '#e74c3c';
    gameState.bots.forEach(bot => {
        mctx.beginPath(); mctx.arc(bot.x * scale, bot.y * scale, 3, 0, Math.PI * 2); mctx.fill();
    });
    mctx.fillStyle = '#c0392b';
    gameState.airdrops.forEach(drop => {
        mctx.fillRect(drop.x * scale - 2, drop.y * scale - 2, 4, 4);
    });
}

function init() {
    minimapCanvas.width = 200; minimapCanvas.height = 200;
    gameState.player = new Player(CONFIG.MAP_SIZE / 2, CONFIG.MAP_SIZE / 2);
    gameState.obstacles = [];
    for (let i = 0; i < CONFIG.OBSTACLE_COUNT; i++) {
        const w = 100 + Math.random() * 200, h = 100 + Math.random() * 200;
        const x = Math.random() * (CONFIG.MAP_SIZE - w), y = Math.random() * (CONFIG.MAP_SIZE - h);
        if (Math.hypot(x + w/2 - gameState.player.x, y + h/2 - gameState.player.y) < 400) { i--; continue; }
        gameState.obstacles.push(new Obstacle(x, y, w, h));
    }
    gameState.decorations = [];
    for (let i = 0; i < CONFIG.DECO_COUNT; i++) {
        gameState.decorations.push(new Decoration(Math.random() * CONFIG.MAP_SIZE, Math.random() * CONFIG.MAP_SIZE, Math.random() > 0.3 ? 'grass' : 'tree'));
    }
    gameState.loot = [];
    for (let i = 0; i < CONFIG.LOOT_COUNT; i++) {
        gameState.loot.push(new Loot(Math.random() * CONFIG.MAP_SIZE, Math.random() * CONFIG.MAP_SIZE, Math.random() > 0.7 ? 'armor' : (Math.random() > 0.5 ? 'health' : 'weapon')));
    }
    gameState.bots = [];
    const names = [...CONFIG.BOT_NAMES];
    for (let i = 0; i < CONFIG.BOT_COUNT; i++) {
        const x = Math.random() * CONFIG.MAP_SIZE, y = Math.random() * CONFIG.MAP_SIZE;
        let onObs = false;
        for (const obs of gameState.obstacles) if (x > obs.x && x < obs.x+obs.w && y > obs.y && y < obs.y+obs.h) onObs = true;
        if (onObs || Math.hypot(x - gameState.player.x, y - gameState.player.y) < 800) { i--; continue; }
        gameState.bots.push(new Bot(x, y, names.splice(Math.floor(Math.random()*names.length), 1)[0] || `Bot_${i}`));
    }
    gameState.bullets = []; gameState.particles = []; gameState.airdrops = [];
    gameState.zone.radius = CONFIG.INITIAL_ZONE_RADIUS;
    gameState.kills = 0; gameState.matchTime = 0; gameState.startTime = Date.now(); gameState.lastAirdrop = 0;
    killCountText.innerText = '0'; timerText.innerText = '0:00'; weaponNameText.innerText = 'Blaster'; armorValText.innerText = '0';
    gameState.isGameOver = false; overlay.classList.add('hidden'); victoryScreen.classList.add('hidden'); killFeed.innerHTML = '';
}

startButton.addEventListener('click', () => { 
    if (audioCtx.state === 'suspended') audioCtx.resume();
    gameState.isStarted = true; gameState.startTime = Date.now(); gameState.lastAirdrop = Date.now();
    startScreen.classList.add('hidden'); 
});

window.addEventListener('keydown', (e) => {
    gameState.keys[e.key.toLowerCase()] = true;
    if (gameState.isGameOver && e.key.toLowerCase() === 'r') init();
});
window.addEventListener('keyup', (e) => gameState.keys[e.key.toLowerCase()] = false);
window.addEventListener('mousemove', (e) => { gameState.mouse.x = e.clientX; gameState.mouse.y = e.clientY; });
window.addEventListener('mousedown', (e) => { if (e.button === 0) gameState.mouse.pressed = true; if (e.button === 2) gameState.mouse.rightPressed = true; });
window.addEventListener('mouseup', (e) => { if (e.button === 0) gameState.mouse.pressed = false; if (e.button === 2) gameState.mouse.rightPressed = false; });
window.addEventListener('contextmenu', (e) => e.preventDefault());

function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener('resize', resize); resize();

function loop() {
    if (gameState.isStarted) {
        if (!gameState.isGameOver) {
            gameState.matchTime = Math.floor((Date.now() - gameState.startTime) / 1000);
            const mins = Math.floor(gameState.matchTime / 60); const secs = gameState.matchTime % 60;
            timerText.innerText = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

            // Airdrop logic
            if (Date.now() - gameState.lastAirdrop > CONFIG.AIRDROP_INTERVAL) {
                const angle = Math.random() * Math.PI * 2;
                const dist = Math.random() * gameState.zone.radius;
                gameState.airdrops.push(new Airdrop(gameState.zone.x + Math.cos(angle)*dist, gameState.zone.y + Math.sin(angle)*dist));
                gameState.lastAirdrop = Date.now();
                const msg = document.createElement('div'); msg.className = 'kill-msg'; msg.innerHTML = `<span style="color:#f1c40f">AIRDROP INBOUND!</span>`;
                killFeed.appendChild(msg); setTimeout(() => msg.remove(), 4000);
            }

            gameState.player.update();
            let tx = gameState.player.x - canvas.width/2, ty = gameState.player.y - canvas.height/2;
            if (gameState.mouse.rightPressed) { tx += (gameState.mouse.x - canvas.width/2)*0.6; ty += (gameState.mouse.y - canvas.height/2)*0.6; }
            gameState.camera.x += (tx - gameState.camera.x)*0.08; gameState.camera.y += (ty - gameState.camera.y)*0.08;
            
            gameState.bots = gameState.bots.filter(b => !b.isDead); gameState.bots.forEach(b => b.update());
            gameState.bullets = gameState.bullets.filter(b => b.life > 0); gameState.bullets.forEach(b => b.update());
            gameState.particles = gameState.particles.filter(p => p.life > 0); gameState.particles.forEach(p => p.update());
            gameState.airdrops.forEach(d => d.update());
            
            gameState.zone.radius -= CONFIG.ZONE_SHRINK_RATE;
            if (gameState.player.isDead) { gameState.isGameOver = true; overlayTitle.innerText = "ELIMINATED"; overlay.classList.remove('hidden'); }
            else if (gameState.bots.length === 0) { showVictory(); }
            aliveCountText.innerText = gameState.bots.length + 1;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#16a085'; ctx.fillRect(-gameState.camera.x, -gameState.camera.y, CONFIG.MAP_SIZE, CONFIG.MAP_SIZE);
        ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 2;
        for (let i=0; i<=CONFIG.MAP_SIZE; i+=200) {
            ctx.beginPath(); ctx.moveTo(i-gameState.camera.x, -gameState.camera.y); ctx.lineTo(i-gameState.camera.x, CONFIG.MAP_SIZE-gameState.camera.y); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(-gameState.camera.x, i-gameState.camera.y); ctx.lineTo(CONFIG.MAP_SIZE-gameState.camera.x, i-gameState.camera.y); ctx.stroke();
        }
        gameState.loot.forEach(l => l.draw()); gameState.decorations.forEach(d => d.draw()); gameState.obstacles.forEach(o => o.draw());
        gameState.airdrops.forEach(d => d.draw());
        ctx.fillStyle = 'rgba(52, 152, 219, 0.2)'; ctx.beginPath(); ctx.rect(-gameState.camera.x, -gameState.camera.y, CONFIG.MAP_SIZE, CONFIG.MAP_SIZE);
        ctx.arc(gameState.zone.x-gameState.camera.x, gameState.zone.y-gameState.camera.y, gameState.zone.radius, 0, Math.PI*2, true); ctx.fill();
        ctx.strokeStyle = '#3498db'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(gameState.zone.x-gameState.camera.x, gameState.zone.y-gameState.camera.y, gameState.zone.radius, 0, Math.PI * 2); ctx.stroke();
        gameState.bullets.forEach(b => b.draw()); gameState.bots.forEach(b => b.draw()); gameState.player.draw(); gameState.particles.forEach(p => p.draw());
        drawMinimap();
    }
    requestAnimationFrame(loop);
}
init(); loop();
