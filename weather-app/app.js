/* ============================================
   SkyPulse — Immersive Weather App
   API + Particle Engine + Dynamic UI
   ============================================ */

// ─── Config ───────────────────────────────────
const API_KEY = 'YOUR_API_KEY_HERE'; // Replace with your OpenWeatherMap API key
const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const ICON_URL = 'https://openweathermap.org/img/wn';
const MAX_RECENT = 5;

// ─── State ────────────────────────────────────
let currentUnit = 'metric'; // 'metric' or 'imperial'
let recentSearches = JSON.parse(localStorage.getItem('skyPulseRecent') || '[]');

// ─── DOM References ───────────────────────────
const $ = (sel) => document.querySelector(sel);
const cityInput = $('#city-input');
const geoBtn = $('#geo-btn');
const unitToggle = $('#unit-toggle');
const loader = $('#loader');
const errorMsg = $('#error-msg');
const errorText = $('#error-text');
const mainContent = $('#main-content');
const bgGradient = $('#bg-gradient');
const canvas = $('#particle-canvas');
const ctx = canvas.getContext('2d');

// Current weather elements
const cwCity = $('#cw-city');
const cwDate = $('#cw-date');
const cwTemp = $('#cw-temp');
const cwUnit = $('#cw-unit');
const cwIcon = $('#cw-icon');
const cwDesc = $('#cw-desc');
const cwFeels = $('#cw-feels');
const cwHumidity = $('#cw-humidity');
const cwWind = $('#cw-wind');
const cwPressure = $('#cw-pressure');
const cwSunrise = $('#cw-sunrise');
const cwSunset = $('#cw-sunset');

const hourlyStrip = $('#hourly-strip');
const forecastGrid = $('#forecast-grid');
const recentList = $('#recent-list');


/* ============================================
   1. API FETCHING
   ============================================ */

async function fetchWeather(query) {
    showLoader();
    try {
        // Build params
        let params;
        if (typeof query === 'string') {
            params = `q=${encodeURIComponent(query)}`;
        } else {
            params = `lat=${query.lat}&lon=${query.lon}`;
        }
        const unitParam = `&units=${currentUnit}&appid=${API_KEY}`;

        // Fetch current + forecast in parallel
        const [currentRes, forecastRes] = await Promise.all([
            fetch(`${BASE_URL}/weather?${params}${unitParam}`),
            fetch(`${BASE_URL}/forecast?${params}${unitParam}`)
        ]);

        if (!currentRes.ok) {
            const errData = await currentRes.json();
            throw new Error(errData.message || 'City not found');
        }

        const current = await currentRes.json();
        const forecast = await forecastRes.json();

        renderCurrentWeather(current);
        renderHourlyForecast(forecast);
        renderDailyForecast(forecast);
        setDynamicBackground(current.weather[0], current.dt, current.sys.sunrise, current.sys.sunset);
        startParticles(current.weather[0]);

        // Save to recent
        if (typeof query === 'string') {
            addToRecent(query);
        } else {
            addToRecent(current.name);
        }

        hideLoader();
        mainContent.classList.remove('hidden');
        errorMsg.classList.add('hidden');

    } catch (err) {
        hideLoader();
        mainContent.classList.add('hidden');
        errorText.textContent = capitalise(err.message);
        errorMsg.classList.remove('hidden');
    }
}

function showLoader() {
    loader.classList.remove('hidden');
    mainContent.classList.add('hidden');
    errorMsg.classList.add('hidden');
}

function hideLoader() {
    loader.classList.add('hidden');
}


/* ============================================
   2. RENDER — Current Weather
   ============================================ */

function renderCurrentWeather(data) {
    const { name, sys, main, weather, wind, dt } = data;
    const w = weather[0];
    const unitSymbol = currentUnit === 'metric' ? '°C' : '°F';
    const speedUnit = currentUnit === 'metric' ? 'm/s' : 'mph';

    cwCity.textContent = `${name}, ${sys.country}`;
    cwDate.textContent = formatFullDate(dt);
    cwTemp.textContent = Math.round(main.temp);
    cwUnit.textContent = unitSymbol;
    cwIcon.src = `${ICON_URL}/${w.icon}@4x.png`;
    cwIcon.alt = w.description;
    cwDesc.textContent = w.description;
    cwFeels.textContent = `${Math.round(main.feels_like)}${unitSymbol}`;
    cwHumidity.textContent = `${main.humidity}%`;
    cwWind.textContent = `${Math.round(wind.speed)} ${speedUnit}`;
    cwPressure.textContent = `${main.pressure} hPa`;
    cwSunrise.textContent = formatTime(sys.sunrise);
    cwSunset.textContent = formatTime(sys.sunset);
}


/* ============================================
   3. RENDER — Hourly Forecast (next 8 × 3h)
   ============================================ */

function renderHourlyForecast(data) {
    hourlyStrip.innerHTML = '';
    const unitSymbol = currentUnit === 'metric' ? '°' : '°';

    data.list.slice(0, 8).forEach((item) => {
        const card = document.createElement('div');
        card.className = 'hourly-card';
        card.innerHTML = `
      <div class="hourly-time">${formatHour(item.dt)}</div>
      <img class="hourly-icon" src="${ICON_URL}/${item.weather[0].icon}@2x.png" alt="${item.weather[0].description}" />
      <div class="hourly-temp">${Math.round(item.main.temp)}${unitSymbol}</div>
    `;
        hourlyStrip.appendChild(card);
    });
}


/* ============================================
   4. RENDER — 5-Day Forecast
   ============================================ */

function renderDailyForecast(data) {
    forecastGrid.innerHTML = '';
    const unitSymbol = currentUnit === 'metric' ? '°' : '°';

    // Group by day, pick midday entry or closest
    const days = {};
    data.list.forEach((item) => {
        const day = new Date(item.dt * 1000).toLocaleDateString('en-US', { weekday: 'short' });
        if (!days[day]) days[day] = [];
        days[day].push(item);
    });

    // Skip today, take up to 5 days
    const dayKeys = Object.keys(days).slice(1, 6);

    dayKeys.forEach((dayName) => {
        const entries = days[dayName];
        const temps = entries.map((e) => e.main.temp);
        const hi = Math.round(Math.max(...temps));
        const lo = Math.round(Math.min(...temps));
        // Use the midday entry for icon/desc
        const mid = entries[Math.floor(entries.length / 2)];

        const card = document.createElement('div');
        card.className = 'forecast-card';
        card.innerHTML = `
      <div class="forecast-day">${dayName}</div>
      <img class="forecast-icon" src="${ICON_URL}/${mid.weather[0].icon}@2x.png" alt="${mid.weather[0].description}" />
      <div class="forecast-desc">${mid.weather[0].description}</div>
      <div class="forecast-temps">
        <span class="forecast-hi">${hi}${unitSymbol}</span>
        <span class="forecast-lo">${lo}${unitSymbol}</span>
      </div>
    `;
        forecastGrid.appendChild(card);
    });
}


/* ============================================
   5. DYNAMIC BACKGROUND
   ============================================ */

const GRADIENTS = {
    clearDay: 'linear-gradient(135deg, #1e90ff, #00bfff, #87ceeb)',
    clearNight: 'linear-gradient(135deg, #0a0a2a, #1a1a4a, #0d0d3b)',
    cloudsDay: 'linear-gradient(135deg, #636e72, #b2bec3, #dfe6e9)',
    cloudsNight: 'linear-gradient(135deg, #1e272e, #2d3436, #485460)',
    rain: 'linear-gradient(135deg, #2c3e50, #4a6274, #34495e)',
    drizzle: 'linear-gradient(135deg, #4b6584, #778ca3, #a4b0be)',
    thunderstorm: 'linear-gradient(135deg, #1a1a2e, #16213e, #0f3460)',
    snow: 'linear-gradient(135deg, #a8c0d6, #d5e5f2, #ecf0f1)',
    mist: 'linear-gradient(135deg, #636e72, #b2bec3, #95a5a6)',
    default: 'linear-gradient(135deg, #0f0c29, #302b63, #24243e)',
};

function setDynamicBackground(weather, dt, sunrise, sunset) {
    const isNight = dt < sunrise || dt > sunset;
    const mainW = weather.main.toLowerCase();

    let gradient;
    if (mainW === 'clear') {
        gradient = isNight ? GRADIENTS.clearNight : GRADIENTS.clearDay;
    } else if (mainW === 'clouds') {
        gradient = isNight ? GRADIENTS.cloudsNight : GRADIENTS.cloudsDay;
    } else if (mainW === 'rain') {
        gradient = GRADIENTS.rain;
    } else if (mainW === 'drizzle') {
        gradient = GRADIENTS.drizzle;
    } else if (mainW === 'thunderstorm') {
        gradient = GRADIENTS.thunderstorm;
    } else if (mainW === 'snow') {
        gradient = GRADIENTS.snow;
    } else if (['mist', 'smoke', 'haze', 'dust', 'fog', 'sand', 'ash', 'squall', 'tornado'].includes(mainW)) {
        gradient = GRADIENTS.mist;
    } else {
        gradient = GRADIENTS.default;
    }

    bgGradient.style.background = gradient;

    // Update text color for light backgrounds
    const isLight = ['snow', 'cloudsDay'].some(k => gradient === GRADIENTS[k]);
    document.body.style.setProperty('--text-primary', isLight ? '#1a1a2e' : '#ffffff');
    document.body.style.setProperty('--text-secondary', isLight ? 'rgba(26,26,46,0.7)' : 'rgba(255,255,255,0.7)');
    document.body.style.setProperty('--text-muted', isLight ? 'rgba(26,26,46,0.5)' : 'rgba(255,255,255,0.45)');
}


/* ============================================
   6. PARTICLE ENGINE (Canvas)
   ============================================ */

let particles = [];
let particleType = 'none';
let animFrameId = null;

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function startParticles(weather) {
    // Cancel any running animation
    if (animFrameId) cancelAnimationFrame(animFrameId);
    particles = [];

    const mainW = weather.main.toLowerCase();

    if (mainW === 'rain' || mainW === 'drizzle') {
        particleType = 'rain';
        createRainParticles(mainW === 'rain' ? 200 : 80);
    } else if (mainW === 'thunderstorm') {
        particleType = 'thunderstorm';
        createRainParticles(250);
    } else if (mainW === 'snow') {
        particleType = 'snow';
        createSnowParticles(120);
    } else if (mainW === 'clear') {
        particleType = 'sparkle';
        createSparkleParticles(50);
    } else if (mainW === 'clouds') {
        particleType = 'cloud';
        createCloudParticles(30);
    } else if (['mist', 'smoke', 'haze', 'fog'].includes(mainW)) {
        particleType = 'mist';
        createMistParticles(40);
    } else {
        particleType = 'none';
    }

    animateParticles();
}

// ── Rain ──
function createRainParticles(count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            length: 15 + Math.random() * 20,
            speed: 8 + Math.random() * 8,
            drift: -1 + Math.random() * 2,
            opacity: 0.2 + Math.random() * 0.4,
        });
    }
}

function drawRain() {
    ctx.strokeStyle = 'rgba(174, 214, 241, 0.5)';
    ctx.lineWidth = 1.5;
    particles.forEach((p) => {
        ctx.globalAlpha = p.opacity;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.drift, p.y + p.length);
        ctx.stroke();

        p.y += p.speed;
        p.x += p.drift;

        if (p.y > canvas.height) {
            p.y = -p.length;
            p.x = Math.random() * canvas.width;
        }
    });
    ctx.globalAlpha = 1;
}

// ── Snow ──
function createSnowParticles(count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            radius: 2 + Math.random() * 4,
            speed: 0.5 + Math.random() * 2,
            sway: Math.random() * Math.PI * 2,
            swaySpeed: 0.01 + Math.random() * 0.02,
            opacity: 0.4 + Math.random() * 0.5,
        });
    }
}

function drawSnow() {
    particles.forEach((p) => {
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        p.y += p.speed;
        p.sway += p.swaySpeed;
        p.x += Math.sin(p.sway) * 0.8;

        if (p.y > canvas.height + p.radius) {
            p.y = -p.radius;
            p.x = Math.random() * canvas.width;
        }
    });
    ctx.globalAlpha = 1;
}

// ── Sparkles (Clear sky) ──
function createSparkleParticles(count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            radius: 1 + Math.random() * 2,
            pulse: Math.random() * Math.PI * 2,
            pulseSpeed: 0.02 + Math.random() * 0.04,
            baseOpacity: 0.3 + Math.random() * 0.5,
            drift: { x: (Math.random() - 0.5) * 0.3, y: (Math.random() - 0.5) * 0.3 },
        });
    }
}

function drawSparkles() {
    particles.forEach((p) => {
        p.pulse += p.pulseSpeed;
        const alpha = p.baseOpacity * (0.5 + 0.5 * Math.sin(p.pulse));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffd700';
        ctx.shadowBlur = 8;
        ctx.shadowColor = 'rgba(255, 215, 0, 0.6)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        p.x += p.drift.x;
        p.y += p.drift.y;

        // Wrap around
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;
    });
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
}

// ── Cloud particles ──
function createCloudParticles(count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height * 0.6,
            radius: 30 + Math.random() * 60,
            speed: 0.15 + Math.random() * 0.3,
            opacity: 0.03 + Math.random() * 0.06,
        });
    }
}

function drawClouds() {
    particles.forEach((p) => {
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        p.x += p.speed;
        if (p.x > canvas.width + p.radius) {
            p.x = -p.radius;
            p.y = Math.random() * canvas.height * 0.6;
        }
    });
    ctx.globalAlpha = 1;
}

// ── Mist particles ──
function createMistParticles(count) {
    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            radius: 50 + Math.random() * 100,
            speed: 0.1 + Math.random() * 0.2,
            opacity: 0.015 + Math.random() * 0.03,
            sway: Math.random() * Math.PI * 2,
            swaySpeed: 0.003 + Math.random() * 0.005,
        });
    }
}

function drawMist() {
    particles.forEach((p) => {
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = '#c8d6e5';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        p.x += p.speed;
        p.sway += p.swaySpeed;
        p.y += Math.sin(p.sway) * 0.5;

        if (p.x > canvas.width + p.radius) {
            p.x = -p.radius;
        }
    });
    ctx.globalAlpha = 1;
}

// ── Thunderstorm flash ──
let flashTimer = 0;
let flashOn = false;

function drawThunderstormFlash() {
    flashTimer++;
    if (flashTimer > 180 + Math.random() * 200) {
        flashOn = true;
        flashTimer = 0;
        setTimeout(() => { flashOn = false; }, 80);
        setTimeout(() => { flashOn = true; }, 150);
        setTimeout(() => { flashOn = false; }, 200);
    }
    if (flashOn) {
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
    }
}

// ── Animation Loop ──
function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    switch (particleType) {
        case 'rain': drawRain(); break;
        case 'thunderstorm': drawRain(); drawThunderstormFlash(); break;
        case 'snow': drawSnow(); break;
        case 'sparkle': drawSparkles(); break;
        case 'cloud': drawClouds(); break;
        case 'mist': drawMist(); break;
    }

    animFrameId = requestAnimationFrame(animateParticles);
}


/* ============================================
   7. RECENT SEARCHES
   ============================================ */

function addToRecent(city) {
    const normalised = city.trim().toLowerCase();
    recentSearches = recentSearches.filter((c) => c.toLowerCase() !== normalised);
    recentSearches.unshift(city.trim());
    if (recentSearches.length > MAX_RECENT) recentSearches.pop();
    localStorage.setItem('skyPulseRecent', JSON.stringify(recentSearches));
    renderRecent();
}

function renderRecent() {
    recentList.innerHTML = '';
    recentSearches.forEach((city) => {
        const chip = document.createElement('button');
        chip.className = 'recent-chip';
        chip.textContent = city;
        chip.addEventListener('click', () => {
            cityInput.value = city;
            fetchWeather(city);
        });
        recentList.appendChild(chip);
    });
}


/* ============================================
   8. UTILITIES
   ============================================ */

function capitalise(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatFullDate(ts) {
    return new Date(ts * 1000).toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });
}

function formatTime(ts) {
    return new Date(ts * 1000).toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit'
    });
}

function formatHour(ts) {
    return new Date(ts * 1000).toLocaleTimeString('en-US', {
        hour: 'numeric', hour12: true
    });
}


/* ============================================
   9. EVENT LISTENERS
   ============================================ */

// Search on Enter
cityInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        const city = cityInput.value.trim();
        if (city) fetchWeather(city);
    }
});

// Geolocation
geoBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
        errorText.textContent = 'Geolocation is not supported by your browser.';
        errorMsg.classList.remove('hidden');
        return;
    }
    navigator.geolocation.getCurrentPosition(
        (pos) => fetchWeather({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => {
            errorText.textContent = 'Unable to retrieve your location.';
            errorMsg.classList.remove('hidden');
        }
    );
});

// Unit toggle
unitToggle.addEventListener('click', () => {
    currentUnit = currentUnit === 'metric' ? 'imperial' : 'metric';
    unitToggle.textContent = currentUnit === 'metric' ? '°C' : '°F';

    // Re-fetch with the last searched city
    const city = cwCity.textContent;
    if (city && city !== '—') {
        const cityName = city.split(',')[0].trim();
        fetchWeather(cityName);
    }
});


/* ============================================
   10. INIT
   ============================================ */

function init() {
    renderRecent();

    // Start ambient particle animation with default
    animateParticles();

    // Auto-detect location on first load
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => fetchWeather({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
            () => {
                // Fallback: show default
                console.log('Location denied, search a city to get started.');
            }
        );
    }
}

init();
