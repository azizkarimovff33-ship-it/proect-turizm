// ============================================================
//  app.js — Main application logic
// ============================================================

let map, markers = [], infoWindows = [], activeFilter = 'all';
const DUSHANBE = { lat: 38.5598, lng: 68.7742 };

// ——— ICON COLORS ———
const TYPE_CONFIG = {
  restaurant: { color: '#e8622a', icon: '🍽️', badge: 'badge-restaurant' },
  hotel:      { color: '#c9a84c', icon: '🏨', badge: 'badge-hotel' },
  shop:       { color: '#2a9d8f', icon: '🛍️', badge: 'badge-shop' },
  school:     { color: '#58a6ff', icon: '🎓', badge: 'badge-school' },
  attraction: { color: '#bc8cff', icon: '🏛️', badge: 'badge-attraction' },
};

// ============================================================
//  MAP INIT
// ============================================================
function initMap() {
  map = new google.maps.Map(document.getElementById('map'), {
    center: DUSHANBE,
    zoom: 14,
    styles: DARK_MAP_STYLE,
    disableDefaultUI: false,
    mapTypeControl: false,
    streetViewControl: true,
    fullscreenControl: true,
  });

  PLACES.forEach(place => addMarker(place));
  renderPlacesGrid();
  initSearch();
}

function addMarker(place) {
  const cfg = TYPE_CONFIG[place.type] || TYPE_CONFIG.restaurant;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="44" height="52" viewBox="0 0 44 52">
      <ellipse cx="22" cy="48" rx="8" ry="4" fill="rgba(0,0,0,0.3)"/>
      <path d="M22 2 C12 2 4 10 4 20 C4 34 22 46 22 46 C22 46 40 34 40 20 C40 10 32 2 22 2Z"
        fill="${cfg.color}" stroke="white" stroke-width="2"/>
      <text x="22" y="25" text-anchor="middle" font-size="16">${cfg.icon}</text>
    </svg>`;

  const marker = new google.maps.Marker({
    position: { lat: place.lat, lng: place.lng },
    map,
    icon: {
      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
      scaledSize: new google.maps.Size(44, 52),
      anchor: new google.maps.Point(22, 46),
    },
    title: locStr(place.name),
    optimized: false,
  });

  marker._placeId = place.id;
  marker._type = place.type;

  marker.addListener('click', () => openModal(place));
  markers.push(marker);
}


// ============================================================
//  PLACES SEARCH — весь Таджикистан (Google Places API)
// ============================================================
let placesService, searchMarkers = [], activeInfoWindow = null;

function guessIcon(types) {
  if (!types) return '📍';
  if (types.some(t => ['restaurant','food','cafe','bar'].includes(t))) return '🍽️';
  if (types.includes('lodging')) return '🏨';
  if (types.some(t => ['store','shop','shopping_mall','supermarket'].includes(t))) return '🛍️';
  if (types.some(t => ['school','university','library'].includes(t))) return '🎓';
  if (types.some(t => ['museum','tourist_attraction','place_of_worship','monument'].includes(t))) return '🏛️';
  if (types.includes('park')) return '🌳';
  if (types.some(t => ['hospital','pharmacy','doctor'].includes(t))) return '🏥';
  if (types.some(t => ['bank','atm','finance'].includes(t))) return '🏦';
  return '📍';
}

function initSearch() {
  placesService = new google.maps.places.PlacesService(map);
  const input = document.getElementById('navSearchInput');
  const btn   = document.getElementById('navSearchBtn');
  const panel = document.getElementById('searchResultsPanel');

  const tajBounds = new google.maps.LatLngBounds(
    new google.maps.LatLng(36.67, 67.34),
    new google.maps.LatLng(41.04, 75.15)
  );

  function doSearch(query) {
    if (!query) return;
    panel.classList.remove('hidden');
    panel.innerHTML = '<div class="search-loading">🔍 Поиск...</div>';
    clearSearchMarkers();

    placesService.textSearch(
      { query: query + ' Таджикистан', bounds: tajBounds },
      (results, status) => {
        panel.innerHTML = '';
        if (status !== google.maps.places.PlacesServiceStatus.OK || !results.length) {
          panel.innerHTML = '<div class="search-no-results">😔 Ничего не найдено. Попробуйте другой запрос.</div>';
          return;
        }
        const top = results.slice(0, 10);
        top.forEach(place => {
          const icon = guessIcon(place.types);
          const stars = place.rating ? '★'.repeat(Math.round(place.rating)) + ' ' + place.rating : '';
          const item = document.createElement('div');
          item.className = 'search-result-item';
          item.innerHTML =
            '<div class="sri-icon">' + icon + '</div>' +
            '<div class="sri-body">' +
              '<div class="sri-name">' + place.name + '</div>' +
              '<div class="sri-addr">' + (place.formatted_address || '') + '</div>' +
              (stars ? '<div class="sri-rating">' + stars + '</div>' : '') +
            '</div>';
          item.addEventListener('click', () => {
            selectSearchResult(place, icon);
            panel.classList.add('hidden');
            input.value = place.name;
          });
          panel.appendChild(item);
          addSearchMarker(place, icon, false);
        });

        if (top.length > 1) {
          const bounds = new google.maps.LatLngBounds();
          top.forEach(p => bounds.extend(p.geometry.location));
          map.fitBounds(bounds);
        } else if (top.length === 1) {
          selectSearchResult(top[0], guessIcon(top[0].types));
        }
      }
    );
  }

  btn.addEventListener('click', () => doSearch(input.value.trim()));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(input.value.trim()); });

  document.addEventListener('click', e => {
    if (!e.target.closest('.nav-search-wrap')) panel.classList.add('hidden');
  });

  let acTimer;
  input.addEventListener('input', () => {
    clearTimeout(acTimer);
    const q = input.value.trim();
    if (q.length < 3) { panel.classList.add('hidden'); return; }
    acTimer = setTimeout(() => {
      panel.classList.remove('hidden');
      panel.innerHTML = '<div class="search-loading">✏️ Поиск...</div>';
      placesService.textSearch(
        { query: q + ' Таджикистан', bounds: tajBounds },
        (results, status) => {
          panel.innerHTML = '';
          if (status !== google.maps.places.PlacesServiceStatus.OK || !results.length) {
            panel.innerHTML = '<div class="search-no-results">Ничего не найдено</div>';
            return;
          }
          results.slice(0, 6).forEach(place => {
            const icon = guessIcon(place.types);
            const item = document.createElement('div');
            item.className = 'search-result-item';
            item.innerHTML =
              '<div class="sri-icon">' + icon + '</div>' +
              '<div class="sri-body">' +
                '<div class="sri-name">' + place.name + '</div>' +
                '<div class="sri-addr">' + (place.formatted_address || '') + '</div>' +
              '</div>';
            item.addEventListener('click', () => {
              selectSearchResult(place, icon);
              panel.classList.add('hidden');
              input.value = place.name;
            });
            panel.appendChild(item);
          });
        }
      );
    }, 450);
  });
}

function addSearchMarker(place, icon, openIW) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="52" viewBox="0 0 44 52">' +
    '<ellipse cx="22" cy="48" rx="8" ry="4" fill="rgba(0,0,0,0.3)"/>' +
    '<path d="M22 2 C12 2 4 10 4 20 C4 34 22 46 22 46 C22 46 40 34 40 20 C40 10 32 2 22 2Z"' +
    ' fill="#58a6ff" stroke="white" stroke-width="2"/>' +
    '<text x="22" y="25" text-anchor="middle" font-size="16">' + icon + '</text>' +
    '</svg>';

  const marker = new google.maps.Marker({
    position: place.geometry.location, map,
    icon: {
      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
      scaledSize: new google.maps.Size(44, 52),
      anchor: new google.maps.Point(22, 46),
    },
    title: place.name, optimized: false, zIndex: 999,
  });

  const addr = place.formatted_address || '';
  const rating = place.rating ? '★'.repeat(Math.round(place.rating)) + ' ' + place.rating : '';
  const lat = place.geometry.location.lat();
  const lng = place.geometry.location.lng();

  const iw = new google.maps.InfoWindow({
    content:
      '<div style="background:#161b22;border:1px solid #c9a84c;border-radius:10px;' +
      'padding:10px 14px;color:#e6edf3;font-family:Noto Sans,sans-serif;min-width:200px">' +
      '<div style="font-weight:700;font-size:1rem;margin-bottom:4px">' + icon + ' ' + place.name + '</div>' +
      (addr ? '<div style="font-size:0.78rem;color:#8b949e">' + addr + '</div>' : '') +
      (rating ? '<div style="color:#c9a84c;font-size:0.8rem;margin-top:4px">' + rating + '</div>' : '') +
      '<a href="https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng + '"' +
      ' target="_blank" style="display:inline-block;margin-top:8px;background:#c9a84c;color:#000;' +
      'padding:4px 10px;border-radius:20px;text-decoration:none;font-size:0.78rem">🧭 Маршрут</a>' +
      '</div>',
  });

  marker.addListener('click', () => {
    if (activeInfoWindow) activeInfoWindow.close();
    iw.open(map, marker);
    activeInfoWindow = iw;
  });

  searchMarkers.push(marker);
  if (openIW !== false) google.maps.event.trigger(marker, 'click');
  return marker;
}

function selectSearchResult(place, icon) {
  if (activeInfoWindow) activeInfoWindow.close();
  clearSearchMarkers();
  const marker = addSearchMarker(place, icon, true);
  map.setCenter(place.geometry.location);
  map.setZoom(16);
  document.getElementById('map-section').scrollIntoView({ behavior: 'smooth' });
}

function clearSearchMarkers() {
  searchMarkers.forEach(m => m.setMap(null));
  searchMarkers = [];
  if (activeInfoWindow) { activeInfoWindow.close(); activeInfoWindow = null; }
}

// ============================================================
//  FILTER
// ============================================================
function applyFilter(filter) {
  activeFilter = filter;
  markers.forEach(m => {
    const show = filter === 'all' || m._type === filter;
    m.setVisible(show);
  });
}

// ============================================================
//  MODAL
// ============================================================
function openModal(place) {
  const modal = document.getElementById('placeModal');
  const cfg = TYPE_CONFIG[place.type] || {};
  const lang = currentLang;

  // images
  document.getElementById('modalImgExt').src = place.imgExt;
  document.getElementById('modalImgInt').src = place.imgInt;
  document.querySelectorAll('.modal-img').forEach(i => i.classList.remove('active'));
  document.getElementById('modalImgExt').classList.add('active');
  document.querySelectorAll('.img-tab').forEach(t => t.classList.remove('active'));
  document.querySelector('.img-tab[data-img="ext"]').classList.add('active');

  // badge
  const badge = document.getElementById('modalBadge');
  badge.className = 'modal-badge ' + (cfg.badge || '');
  badge.textContent = (cfg.icon || '') + ' ' + t('badge' + capitalize(place.type));

  // name & address
  document.getElementById('modalName').textContent = locStr(place.name);
  document.querySelector('#modalAddress span').textContent = locStr(place.address);

  // rating stars
  const stars = '★'.repeat(Math.round(place.rating)) + '☆'.repeat(5 - Math.round(place.rating));
  document.getElementById('modalRating').innerHTML =
    `<span style="color:var(--gold)">${stars}</span> <span style="color:var(--text-muted);font-size:0.85rem">${place.rating} / 5</span>`;

  // prices
  const pricesEl = document.getElementById('modalPrices');
  pricesEl.innerHTML = `<h4>${t('pricesTitle')}</h4>`;
  (place.prices || []).forEach(p => {
    pricesEl.innerHTML += `<div class="price-item">
      <span>${locStr(p.item)}</span>
      <span class="price-val">${p.price}</span>
    </div>`;
  });

  // reviews
  const revEl = document.getElementById('modalReviews');
  revEl.innerHTML = `<h4>${t('reviewsTitle')}</h4>`;
  (place.reviews || []).forEach(r => {
    revEl.innerHTML += `<div class="review-card">
      <div class="review-author">${r.author}</div>
      <div class="review-text">${locStr(r.text)}</div>
    </div>`;
  });

  // directions link
  document.getElementById('modalDirections').href =
    `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;

  modal.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('placeModal').classList.add('hidden');
}

// image tab switching
document.querySelectorAll('.img-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.img-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const which = tab.dataset.img;
    document.querySelectorAll('.modal-img').forEach(i => i.classList.remove('active'));
    document.getElementById(which === 'ext' ? 'modalImgExt' : 'modalImgInt').classList.add('active');
  });
});

document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalBackdrop').addEventListener('click', closeModal);

// ============================================================
//  PLACES GRID
// ============================================================
function renderPlacesGrid() {
  const grid = document.getElementById('placesGrid');
  grid.innerHTML = '';
  PLACES.forEach(place => {
    const cfg = TYPE_CONFIG[place.type] || {};
    const card = document.createElement('div');
    card.className = 'place-card';
    card.innerHTML = `
      <img class="place-card-img" src="${place.imgExt}" alt="${locStr(place.name)}" loading="lazy" />
      <div class="place-card-body">
        <span class="place-card-badge ${cfg.badge || ''}">${cfg.icon || ''} ${t('badge' + capitalize(place.type))}</span>
        <h3>${locStr(place.name)}</h3>
        <p class="place-card-addr">📍 ${locStr(place.address)}</p>
        <div class="place-card-rating">
          <span style="color:var(--gold)">${'★'.repeat(Math.round(place.rating))}</span>
          <span style="color:var(--text-muted);font-size:0.8rem"> ${place.rating}</span>
        </div>
      </div>`;
    card.addEventListener('click', () => {
      openModal(place);
      document.getElementById('map-section').scrollIntoView({ behavior: 'smooth' });
    });
    grid.appendChild(card);
  });
}

// ============================================================
//  SETTINGS PANEL
// ============================================================
document.getElementById('settingsBtn').addEventListener('click', () => {
  document.getElementById('settingsPanel').classList.toggle('hidden');
});
document.getElementById('closeSettings').addEventListener('click', () => {
  document.getElementById('settingsPanel').classList.add('hidden');
});

// Language
document.getElementById('langSelect').addEventListener('change', e => {
  currentLang = e.target.value;
  applyTranslations();
  renderPlacesGrid(); // re-render with new lang
  // update open modal if any
});

// Filter chips
document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    applyFilter(chip.dataset.filter);
  });
});

// Geolocation
document.getElementById('geoBtn').addEventListener('click', () => {
  const status = document.getElementById('geoStatus');
  status.textContent = t('geoSearching');
  if (!navigator.geolocation) { status.textContent = t('geoError'); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    const userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    map.setCenter(userPos);
    map.setZoom(15);
    status.textContent = t('geoFound');
    // place a user marker
    new google.maps.Marker({
      position: userPos, map,
      title: 'You are here',
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 12, fillColor: '#4299e1', fillOpacity: 1,
        strokeColor: '#fff', strokeWeight: 3,
      }
    });
    document.getElementById('map-section').scrollIntoView({ behavior: 'smooth' });
  }, () => { status.textContent = t('geoError'); });
});

// ============================================================
//  AI CHAT
// ============================================================
const SYSTEM_PROMPT = `You are a friendly and knowledgeable AI travel guide for Dushanbe, Tajikistan. 
You help tourists discover restaurants, hotels, shops, schools, and attractions. 
You know about Tajik culture, cuisine (plov, lagman, manti, kurutob, shashlik), 
local customs, Rudaki Park, the National Museum, Palace of Nations, bazaars, and more.
Always answer in the same language the user writes in.
Keep answers concise, helpful and enthusiastic. Use emojis to make it friendly.`;

const chatMessages = document.getElementById('chatMessages');
const chatInput = document.getElementById('chatInput');

// История сообщений (как ChatGPT — помнит весь разговор)
let chatHistory = [];

async function sendChat() {
  const text = chatInput.value.trim();
  if (!text) return;

  const apiKey = window.OPENROUTER_API_KEY || '';
  if (!apiKey || apiKey === 'YOUR_OPENROUTER_API_KEY_HERE') {
    appendMsg('bot', '🤖', '⚠️ Вставьте ваш OpenRouter API ключ в index.html (window.OPENROUTER_API_KEY)');
    return;
  }

  chatInput.value = '';
  appendMsg('user', '👤', text);
  chatHistory.push({ role: 'user', content: text });

  const typingId = 'typing-' + Date.now();
  appendMsg('bot', '🤖', '●●●', typingId, true);

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey,
        'HTTP-Referer': window.location.href,
        'X-Title': 'Discover Tajikistan'
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-3.1-8b-instruct:free',
        max_tokens: 1000,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...chatHistory
        ]
      })
    });

    const data = await response.json();
    document.getElementById(typingId)?.remove();

    if (!response.ok) {
      const errMsg = data.error?.message || 'Ошибка API ' + response.status;
      appendMsg('bot', '🤖', '⚠️ ' + errMsg);
      chatHistory.pop();
      return;
    }

    const reply = data.choices?.[0]?.message?.content || 'Извините, не могу ответить.';
    chatHistory.push({ role: 'assistant', content: reply });
    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
    appendMsg('bot', '🤖', reply);

  } catch (err) {
    document.getElementById(typingId)?.remove();
    appendMsg('bot', '🤖', '⚠️ Ошибка подключения: ' + err.message);
    chatHistory.pop();
  }
}

function appendMsg(role, avatar, text, id, isTyping) {
  const div = document.createElement('div');
  div.className = 'chat-msg ' + role + (isTyping ? ' typing' : '');
  if (id) div.id = id;
  div.innerHTML = `<div class="msg-avatar">${avatar}</div><div class="msg-bubble">${text}</div>`;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

document.getElementById('chatSend').addEventListener('click', sendChat);
chatInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });

// ============================================================
//  HELPERS
// ============================================================
function capitalize(str) { return str ? str.charAt(0).toUpperCase() + str.slice(1) : ''; }

// ============================================================
//  DARK MAP STYLE
// ============================================================
const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1d2c4d' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8ec3b9' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a3646' }] },
  { featureType: 'administrative.country', elementType: 'geometry.stroke', stylers: [{ color: '#4b6878' }] },
  { featureType: 'administrative.land_parcel', elementType: 'labels.text.fill', stylers: [{ color: '#64779e' }] },
  { featureType: 'administrative.province', elementType: 'geometry.stroke', stylers: [{ color: '#4b6878' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry.stroke', stylers: [{ color: '#334e87' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#023e58' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#283d6a' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#6f9ba5' }] },
  { featureType: 'poi', elementType: 'labels.text.stroke', stylers: [{ color: '#1d2c4d' }] },
  { featureType: 'poi.park', elementType: 'geometry.fill', stylers: [{ color: '#023e58' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#3C7680' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#304a7d' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#98a5be' }] },
  { featureType: 'road', elementType: 'labels.text.stroke', stylers: [{ color: '#1d2c4d' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#2c6675' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#255763' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#b0d5ce' }] },
  { featureType: 'road.highway', elementType: 'labels.text.stroke', stylers: [{ color: '#023747' }] },
  { featureType: 'transit', elementType: 'labels.text.fill', stylers: [{ color: '#98a5be' }] },
  { featureType: 'transit', elementType: 'labels.text.stroke', stylers: [{ color: '#1d2c4d' }] },
  { featureType: 'transit.line', elementType: 'geometry.fill', stylers: [{ color: '#283d6a' }] },
  { featureType: 'transit.station', elementType: 'geometry', stylers: [{ color: '#3a4762' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e1626' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#4e6d70' }] },
];

// Init translations on load
document.addEventListener('DOMContentLoaded', () => {
  applyTranslations();
});
