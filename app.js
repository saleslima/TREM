(() => {
  'use strict';

  const STORAGE_KEY = 'alertaEstacaoSP:v1';
  const state = {
    selectedStation: null,
    selectedLine: 'all',
    search: '',
    watchId: null,
    lastPosition: null,
    monitoring: false,
    alarmActive: false,
    alarmDismissed: false,
    currentAlarmTriggeredByGps: false,
    alarmTimer: null,
    vibrateTimer: null,
    audioContext: null,
    wakeLock: null,
    map: null,
    userMarker: null,
    destinationMarker: null,
    routeLine: null,
    alertCircle: null,
    mapShouldFit: true,
    settings: {
      radius: 200,
      sound: true,
      vibrate: true,
      wakeLock: true
    }
  };

  const el = {
    statusTitle: document.getElementById('statusTitle'),
    statusText: document.getElementById('statusText'),
    statusDot: document.getElementById('statusDot'),
    selectedPanel: document.getElementById('selectedPanel'),
    selectedName: document.getElementById('selectedName'),
    selectedMeta: document.getElementById('selectedMeta'),
    clearSelectedBtn: document.getElementById('clearSelectedBtn'),
    distanceValue: document.getElementById('distanceValue'),
    accuracyValue: document.getElementById('accuracyValue'),
    radiusValue: document.getElementById('radiusValue'),
    distanceProgress: document.getElementById('distanceProgress'),
    startBtn: document.getElementById('startBtn'),
    stopBtn: document.getElementById('stopBtn'),
    testAlarmBtn: document.getElementById('testAlarmBtn'),
    stopAlarmBtn: document.getElementById('stopAlarmBtn'),
    overlayStopAlarmBtn: document.getElementById('overlayStopAlarmBtn'),
    alarmOverlay: document.getElementById('alarmOverlay'),
    alarmMessage: document.getElementById('alarmMessage'),
    radiusInput: document.getElementById('radiusInput'),
    soundToggle: document.getElementById('soundToggle'),
    vibrateToggle: document.getElementById('vibrateToggle'),
    wakeLockToggle: document.getElementById('wakeLockToggle'),
    searchInput: document.getElementById('searchInput'),
    lineFilters: document.getElementById('lineFilters'),
    stationList: document.getElementById('stationList'),
    stationCount: document.getElementById('stationCount'),
    liveMap: document.getElementById('liveMap'),
    mapStatus: document.getElementById('mapStatus'),
    recenterMapBtn: document.getElementById('recenterMapBtn'),
    googleMapsLink: document.getElementById('googleMapsLink')
  };

  const normalize = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  const formatMeters = (meters) => {
    if (!Number.isFinite(meters)) return '—';
    if (meters >= 1000) return `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
    return `${Math.round(meters)} m`;
  };

  const stationById = (id) => window.STATIONS.find((station) => station.id === id) || null;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      state.selectedStation = saved.selectedStationId ? stationById(saved.selectedStationId) : null;
      state.selectedLine = saved.selectedLine || 'all';
      state.search = saved.search || '';
      state.settings = {
        ...state.settings,
        ...(saved.settings || {})
      };
      state.lastPosition = saved.lastPosition || null;
    } catch (error) {
      console.warn('Não foi possível ler localStorage:', error);
    }
  }

  function saveState() {
    const payload = {
      selectedStationId: state.selectedStation?.id || null,
      selectedLine: state.selectedLine,
      search: state.search,
      settings: state.settings,
      lastPosition: state.lastPosition,
      savedAt: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  function setStatus(kind, title, text) {
    el.statusTitle.textContent = title;
    el.statusText.textContent = text;
    el.statusDot.className = 'status-dot';
    if (kind === 'active') el.statusDot.classList.add('active');
    if (kind === 'alarm') el.statusDot.classList.add('alarm');
  }

  function haversineDistanceMeters(a, b) {
    const earthRadius = 6371000;
    const toRad = (deg) => deg * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const x = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * earthRadius * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  function lineLabel(lineId) {
    return window.LINE_DEFINITIONS[lineId]?.name || `Linha ${lineId}`;
  }

  function makeLineTags(station) {
    return station.lines.map((lineId) => {
      const def = window.LINE_DEFINITIONS[lineId];
      return `<span class="line-tag" style="background:${def.color}" title="${def.name}">${lineId}</span>`;
    }).join('');
  }

  function setMapStatus(message) {
    if (el.mapStatus) el.mapStatus.textContent = message;
  }

  function mapAvailable() {
    return Boolean(window.L && el.liveMap);
  }

  function makeMapIcon(type) {
    if (!window.L) return undefined;
    const content = type === 'destination' ? '🏁' : '●';
    const className = type === 'destination' ? 'destination-marker' : 'live-marker';
    return window.L.divIcon({
      html: `<span class="${className}">${content}</span>`,
      className: '',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -18]
    });
  }

  function ensureMap() {
    if (!el.liveMap) return false;
    if (!mapAvailable()) {
      setMapStatus('Mapa indisponível. Verifique a internet para carregar o mapa.');
      return false;
    }
    if (state.map) return true;

    state.map = window.L.map(el.liveMap, {
      zoomControl: true,
      attributionControl: true
    }).setView([-23.5505, -46.6333], 11);

    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(state.map);

    state.routeLine = window.L.polyline([], {
      color: '#1d4ed8',
      weight: 4,
      opacity: 0.85,
      dashArray: '8 10'
    }).addTo(state.map);

    window.setTimeout(() => state.map.invalidateSize(), 120);
    return true;
  }

  function updateGoogleMapsLink() {
    if (!el.googleMapsLink || !state.selectedStation) return;
    const destination = `${state.selectedStation.lat},${state.selectedStation.lon}`;
    const origin = state.lastPosition ? `&origin=${state.lastPosition.lat},${state.lastPosition.lon}` : '';
    el.googleMapsLink.href = `https://www.google.com/maps/dir/?api=1${origin}&destination=${destination}&travelmode=transit`;
  }

  function clearMap() {
    if (!state.map) return;
    [state.userMarker, state.destinationMarker, state.alertCircle].forEach((layer) => {
      if (layer) state.map.removeLayer(layer);
    });
    state.userMarker = null;
    state.destinationMarker = null;
    state.alertCircle = null;
    if (state.routeLine) state.routeLine.setLatLngs([]);
    setMapStatus('Escolha uma estação para exibir no mapa.');
  }

  function updateMapDestination() {
    if (!state.selectedStation) {
      clearMap();
      return;
    }
    if (!ensureMap()) return;

    const destination = state.selectedStation;
    const destinationLatLng = [destination.lat, destination.lon];

    if (!state.destinationMarker) {
      state.destinationMarker = window.L.marker(destinationLatLng, { icon: makeMapIcon('destination') }).addTo(state.map);
    } else {
      state.destinationMarker.setLatLng(destinationLatLng);
    }
    state.destinationMarker.bindPopup(`<strong>${destination.name}</strong><br>${destination.city}`).openPopup();

    if (!state.alertCircle) {
      state.alertCircle = window.L.circle(destinationLatLng, {
        radius: state.settings.radius,
        color: '#dc2626',
        fillColor: '#dc2626',
        weight: 2,
        opacity: 0.75,
        fillOpacity: 0.12
      }).addTo(state.map);
    } else {
      state.alertCircle.setLatLng(destinationLatLng);
      state.alertCircle.setRadius(state.settings.radius);
    }

    updateGoogleMapsLink();
    if (state.lastPosition) {
      const distance = haversineDistanceMeters(state.lastPosition, destination);
      updateMapPosition(state.lastPosition, distance, false);
    } else {
      setMapStatus(`Destino no mapa: ${destination.name}. Inicie o alerta para ver seu deslocamento em tempo real.`);
      state.map.setView(destinationLatLng, 15);
    }
    window.setTimeout(() => state.map.invalidateSize(), 120);
  }

  function fitMapToTrip(force = false) {
    if (!state.map || !state.selectedStation) return;
    const points = [[state.selectedStation.lat, state.selectedStation.lon]];
    if (state.lastPosition) points.push([state.lastPosition.lat, state.lastPosition.lon]);
    const bounds = window.L.latLngBounds(points);
    if (points.length === 1) {
      state.map.setView(points[0], 15);
      return;
    }
    if (force || state.mapShouldFit) {
      state.map.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 });
      state.mapShouldFit = false;
    }
  }

  function updateMapPosition(coords, distance = null, allowFit = true) {
    if (!state.selectedStation || !ensureMap()) return;

    const userLatLng = [coords.lat, coords.lon];
    const destLatLng = [state.selectedStation.lat, state.selectedStation.lon];

    if (!state.userMarker) {
      state.userMarker = window.L.marker(userLatLng, { icon: makeMapIcon('user') }).addTo(state.map);
    } else {
      state.userMarker.setLatLng(userLatLng);
    }
    state.userMarker.bindPopup('Sua localização atual');

    if (state.routeLine) state.routeLine.setLatLngs([userLatLng, destLatLng]);
    if (state.alertCircle) state.alertCircle.setRadius(state.settings.radius);

    updateGoogleMapsLink();
    const distanceText = Number.isFinite(distance) ? formatMeters(distance) : '—';
    const accuracyText = Number.isFinite(coords.accuracy) ? formatMeters(coords.accuracy) : '—';
    setMapStatus(`Atualizando em tempo real • distância: ${distanceText} • precisão: ${accuracyText}`);

    if (allowFit) fitMapToTrip();
  }

  function renderFilters() {
    const buttons = [
      { id: 'all', label: 'Todas', color: '#111827' },
      ...Object.entries(window.LINE_DEFINITIONS).map(([id, def]) => ({ id, label: id, color: def.color }))
    ];

    el.lineFilters.innerHTML = buttons.map((button) => `
      <button class="filter-pill ${state.selectedLine === button.id ? 'active' : ''}"
              type="button"
              data-line="${button.id}"
              style="${state.selectedLine === button.id ? `background:${button.color}` : ''}">
        ${button.label}
      </button>
    `).join('');
  }

  function renderStations() {
    const query = normalize(state.search);
    const filtered = window.STATIONS
      .filter((station) => state.selectedLine === 'all' || station.lines.includes(state.selectedLine))
      .filter((station) => {
        if (!query) return true;
        const haystack = normalize(`${station.name} ${station.city} ${station.lines.map(lineLabel).join(' ')}`);
        return haystack.includes(query);
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    el.stationCount.textContent = filtered.length;
    el.stationList.innerHTML = filtered.length ? filtered.map((station) => `
      <article class="station-card">
        <div>
          <h3>${station.name}</h3>
          <p>${station.city} • ${station.lat.toFixed(5)}, ${station.lon.toFixed(5)}</p>
          <div class="line-tags">${makeLineTags(station)}</div>
        </div>
        <button class="ghost-button" type="button" data-station-id="${station.id}">Selecionar</button>
      </article>
    `).join('') : '<p class="muted">Nenhuma estação encontrada.</p>';
  }

  function renderSelected() {
    el.radiusInput.value = state.settings.radius;
    el.radiusValue.textContent = `${state.settings.radius} m`;
    el.soundToggle.checked = state.settings.sound;
    el.vibrateToggle.checked = state.settings.vibrate;
    el.wakeLockToggle.checked = state.settings.wakeLock;
    el.searchInput.value = state.search;

    if (!state.selectedStation) {
      el.selectedPanel.hidden = true;
      clearMap();
      setStatus('idle', 'Pronto para configurar', 'Selecione uma estação e toque em “Iniciar alerta”.');
      return;
    }

    const station = state.selectedStation;
    el.selectedPanel.hidden = false;
    el.selectedName.textContent = station.name;
    el.selectedMeta.textContent = `${station.city} • ${station.lines.map(lineLabel).join(' • ')}`;
    el.startBtn.disabled = state.monitoring;
    el.stopBtn.disabled = !state.monitoring;

    window.setTimeout(updateMapDestination, 80);

    if (!state.monitoring && !state.alarmActive) {
      setStatus('idle', 'Destino definido', 'Toque em “Iniciar alerta” para ativar o GPS durante a viagem.');
    }
  }

  function renderAll() {
    renderFilters();
    renderStations();
    renderSelected();
  }

  function selectStation(stationId) {
    stopAlarm(false);
    state.alarmDismissed = false;
    state.mapShouldFit = true;
    state.selectedStation = stationById(stationId);
    saveState();
    renderSelected();
    window.scrollTo({ top: 120, behavior: 'smooth' });
  }

  function clearSelected() {
    stopMonitoring();
    stopAlarm(false);
    state.alarmDismissed = false;
    state.mapShouldFit = true;
    state.selectedStation = null;
    state.lastPosition = null;
    el.distanceValue.textContent = '—';
    el.accuracyValue.textContent = '—';
    el.distanceProgress.style.width = '0%';
    clearMap();
    saveState();
    renderSelected();
  }

  async function requestWakeLock() {
    if (!state.settings.wakeLock || !('wakeLock' in navigator)) return;
    try {
      state.wakeLock = await navigator.wakeLock.request('screen');
      state.wakeLock.addEventListener('release', () => {
        state.wakeLock = null;
      });
    } catch (error) {
      console.warn('Wake Lock indisponível:', error);
    }
  }

  async function releaseWakeLock() {
    if (!state.wakeLock) return;
    try {
      await state.wakeLock.release();
    } catch (error) {
      console.warn('Não foi possível liberar Wake Lock:', error);
    }
    state.wakeLock = null;
  }

  async function startMonitoring() {
    if (!state.selectedStation) {
      setStatus('idle', 'Selecione uma estação', 'Escolha o destino antes de iniciar o alerta.');
      return;
    }

    if (!('geolocation' in navigator)) {
      setStatus('alarm', 'GPS indisponível', 'Este navegador não oferece suporte à geolocalização.');
      return;
    }

    stopAlarm(false);
    state.alarmDismissed = false;
    ensureAudioUnlocked();
    await requestWakeLock();

    const options = {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000
    };

    state.watchId = navigator.geolocation.watchPosition(onPosition, onPositionError, options);
    state.monitoring = true;
    el.startBtn.disabled = true;
    el.stopBtn.disabled = false;
    setStatus('active', 'Monitorando localização', 'Mantenha o GPS ligado e a página aberta até chegar ao destino.');
  }

  function stopMonitoring() {
    if (state.watchId !== null) {
      navigator.geolocation.clearWatch(state.watchId);
      state.watchId = null;
    }
    state.monitoring = false;
    releaseWakeLock();
    el.startBtn.disabled = !state.selectedStation;
    el.stopBtn.disabled = true;
    if (!state.alarmActive && state.selectedStation) {
      setStatus('idle', 'Monitoramento parado', 'Toque em “Iniciar alerta” para reativar o GPS.');
    }
  }

  function onPosition(position) {
    const coords = {
      lat: position.coords.latitude,
      lon: position.coords.longitude,
      accuracy: position.coords.accuracy,
      speed: position.coords.speed,
      timestamp: position.timestamp
    };
    state.lastPosition = coords;
    saveState();

    const destination = state.selectedStation;
    if (!destination) return;

    const distance = haversineDistanceMeters(coords, destination);
    el.distanceValue.textContent = formatMeters(distance);
    el.accuracyValue.textContent = formatMeters(coords.accuracy);
    updateMapPosition(coords, distance);

    const progress = Math.max(0, Math.min(100, 100 - ((distance - state.settings.radius) / 2000) * 100));
    el.distanceProgress.style.width = `${progress}%`;

    if (!state.alarmActive) {
      setStatus('active', 'Monitorando localização', `Destino: ${destination.name}. Distância atual: ${formatMeters(distance)}.`);
    }

    const accuracyAllowance = Math.min(Math.max(coords.accuracy || 0, 0), 80);
    const triggerDistance = state.settings.radius + accuracyAllowance;

    // Depois que o usuário toca em “Parar alarme” na chegada, não dispare novamente
    // enquanto ele permanecer dentro da área da estação. Libera de novo só se afastar.
    if (state.alarmDismissed && distance > triggerDistance + 150) {
      state.alarmDismissed = false;
    }

    if (!state.alarmDismissed && distance <= triggerDistance) {
      triggerAlarm(distance);
    }
  }

  function onPositionError(error) {
    const messages = {
      1: 'Permissão negada. Ative a localização para este site no navegador.',
      2: 'Localização indisponível. Verifique GPS, internet e economia de bateria.',
      3: 'Tempo esgotado ao tentar obter localização. Tente novamente.'
    };
    setStatus('alarm', 'Erro de localização', messages[error.code] || 'Não foi possível acessar sua localização.');
  }

  function ensureAudioUnlocked() {
    if (!state.audioContext) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) state.audioContext = new AudioContext();
    }
    if (state.audioContext?.state === 'suspended') {
      state.audioContext.resume().catch(() => {});
    }
  }

  function playBeepSequence() {
    if (!state.settings.sound) return;
    ensureAudioUnlocked();
    const ctx = state.audioContext;
    if (!ctx) return;

    const now = ctx.currentTime;
    [0, 0.32, 0.64].forEach((offset) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, now + offset);
      oscillator.frequency.exponentialRampToValueAtTime(1320, now + offset + 0.18);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.38, now + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(now + offset);
      oscillator.stop(now + offset + 0.25);
    });
  }

  function vibratePattern() {
    if (!state.settings.vibrate || !('vibrate' in navigator)) return;
    navigator.vibrate([700, 180, 700, 180, 900]);
  }

  function triggerAlarm(distance = null) {
    if (state.alarmActive) return;
    state.alarmActive = true;
    state.currentAlarmTriggeredByGps = Number.isFinite(distance);
    el.stopAlarmBtn.disabled = false;
    el.alarmOverlay.hidden = false;
    const stationName = state.selectedStation?.name || 'sua estação';
    el.alarmMessage.textContent = `Você está a ${distance ? formatMeters(distance) : 'aproximadamente 200 m'} de ${stationName}. Prepare-se para descer.`;
    setStatus('alarm', 'Alarme disparado', `Você está chegando em ${stationName}.`);
    playBeepSequence();
    vibratePattern();
    state.alarmTimer = window.setInterval(playBeepSequence, 1800);
    state.vibrateTimer = window.setInterval(vibratePattern, 2200);
  }

  function stopAlarm(markDismissed = true) {
    const wasArrivalAlarm = state.currentAlarmTriggeredByGps;
    if (state.alarmTimer) window.clearInterval(state.alarmTimer);
    if (state.vibrateTimer) window.clearInterval(state.vibrateTimer);
    state.alarmTimer = null;
    state.vibrateTimer = null;
    state.alarmActive = false;
    state.currentAlarmTriggeredByGps = false;
    el.alarmOverlay.hidden = true;
    el.stopAlarmBtn.disabled = true;
    if ('vibrate' in navigator) navigator.vibrate(0);

    if (markDismissed && wasArrivalAlarm && state.monitoring && state.selectedStation) {
      state.alarmDismissed = true;
      setStatus('idle', 'Alarme confirmado', 'O alarme foi parado e não tocará novamente enquanto você estiver nesta estação.');
      return;
    }

    if (state.monitoring && state.selectedStation) {
      setStatus('active', 'Monitorando localização', `Destino: ${state.selectedStation.name}.`);
    } else if (state.selectedStation) {
      setStatus('idle', 'Destino definido', 'Toque em “Iniciar alerta” para ativar o GPS durante a viagem.');
    }
  }

  function bindEvents() {
    el.lineFilters.addEventListener('click', (event) => {
      const button = event.target.closest('[data-line]');
      if (!button) return;
      state.selectedLine = button.dataset.line;
      saveState();
      renderAll();
    });

    el.stationList.addEventListener('click', (event) => {
      const button = event.target.closest('[data-station-id]');
      if (!button) return;
      selectStation(button.dataset.stationId);
    });

    el.searchInput.addEventListener('input', (event) => {
      state.search = event.target.value;
      saveState();
      renderStations();
    });

    el.radiusInput.addEventListener('change', (event) => {
      const value = Number.parseInt(event.target.value, 10);
      state.settings.radius = Math.min(Math.max(Number.isFinite(value) ? value : 200, 100), 1000);
      if (state.alertCircle) state.alertCircle.setRadius(state.settings.radius);
      saveState();
      renderSelected();
    });

    el.soundToggle.addEventListener('change', (event) => {
      state.settings.sound = event.target.checked;
      saveState();
    });

    el.vibrateToggle.addEventListener('change', (event) => {
      state.settings.vibrate = event.target.checked;
      saveState();
    });

    el.wakeLockToggle.addEventListener('change', async (event) => {
      state.settings.wakeLock = event.target.checked;
      saveState();
      if (state.monitoring && state.settings.wakeLock) await requestWakeLock();
      if (!state.settings.wakeLock) await releaseWakeLock();
    });

    el.startBtn.addEventListener('click', startMonitoring);
    el.stopBtn.addEventListener('click', stopMonitoring);
    el.testAlarmBtn.addEventListener('click', () => triggerAlarm());
    el.stopAlarmBtn.addEventListener('click', stopAlarm);
    el.overlayStopAlarmBtn.addEventListener('click', stopAlarm);
    el.clearSelectedBtn.addEventListener('click', clearSelected);
    el.recenterMapBtn.addEventListener('click', () => {
      state.mapShouldFit = true;
      fitMapToTrip(true);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.monitoring) requestWakeLock();
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js').catch((error) => {
        console.warn('Service Worker não registrado:', error);
      });
    });
  }

  function init() {
    if (!Array.isArray(window.STATIONS) || !window.STATIONS.length) {
      setStatus('alarm', 'Base não carregada', 'Não foi possível carregar a lista de estações.');
      return;
    }
    loadState();
    bindEvents();
    renderAll();
    registerServiceWorker();
  }

  init();
})();
