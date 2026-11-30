'use strict';

/* ================= Constantes ================= */

// Pass Interrail Global (adulte, 2e classe) — prix indicatifs 2025, modifiables.
const PASSES = [
  { id: 'flexi-4',  kind: 'flexi',      days: 4,  label: '4 jours dans 1 mois',  price: 276 },
  { id: 'flexi-5',  kind: 'flexi',      days: 5,  label: '5 jours dans 1 mois',  price: 327 },
  { id: 'flexi-7',  kind: 'flexi',      days: 7,  label: '7 jours dans 1 mois',  price: 400 },
  { id: 'flexi-10', kind: 'flexi',      days: 10, label: '10 jours dans 1 mois', price: 505 },
  { id: 'flexi-15', kind: 'flexi',      days: 15, label: '15 jours dans 1 mois', price: 663 },
  { id: 'cont-15',  kind: 'continuous', days: 15, label: '15 jours continus',    price: 639 },
  { id: 'cont-22',  kind: 'continuous', days: 22, label: '22 jours continus',   price: 786 },
  { id: 'cont-30',  kind: 'continuous', days: 30, label: '1 mois continu',      price: 972 },
  { id: 'cont-60',  kind: 'continuous', days: 60, label: '2 mois continus',     price: 1150 },
  { id: 'cont-90',  kind: 'continuous', days: 90, label: '3 mois continus',     price: 1398 }
];

const PALETTE = ['#2563eb', '#dc2626', '#ea580c', '#65a30d', '#0891b2', '#7c3aed',
  '#db2777', '#ca8a04', '#0f766e', '#4f46e5', '#b45309', '#15803d'];

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const STORAGE_KEY = 'interrail-planner-v1';

/* ================= État ================= */

function defaultState() {
  return {
    tripName: 'Mon Interrail',
    startDate: null,
    passId: 'flexi-7',
    passPrice: 400,
    homeCountry: 'France',
    homeCity: null,
    cities: []
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.cities)) return null;
    return Object.assign(defaultState(), s);
  } catch (e) {
    return null;
  }
}

function normalizeCities(s) {
  s.cities = (s.cities || []).map(c => ({
    id: c.id || uid(),
    name: c.name || 'Ville',
    country: c.country || '',
    lat: (typeof c.lat === 'number') ? c.lat : null,
    lon: (typeof c.lon === 'number') ? c.lon : null,
    // Dates épinglées par l'utilisateur ; null = calculées automatiquement
    arrival: (typeof c.arrival === 'string' && c.arrival) ? c.arrival : null,
    departure: (typeof c.departure === 'string' && c.departure) ? c.departure : null,
    days: Number.isFinite(c.days) ? c.days : 2,
    lodging: Number.isFinite(c.lodging) ? c.lodging : 0,
    food: Number.isFinite(c.food) ? c.food : 0,
    travelTo: Object.assign({
      mode: 'pass', price: 0, travelDays: 1, night: false,
      reservation: false, resPrice: 0, homeCountry: false
    }, c.travelTo || {})
  }));
  if (!s.homeCountry) s.homeCountry = 'France';
  return s;
}

let state = load() || defaultState();
normalizeCities(state);

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* stockage indisponible */ }
}

/* ================= Utilitaires ================= */

const $ = (sel) => document.querySelector(sel);

function uid() {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function normalize(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function parseDate(s) {
  if (!s) return null;
  const d = new Date(s + 'T12:00:00');
  return isNaN(d) ? null : d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function addMonths(date, n) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  return d;
}

function diffDays(a, b) {
  return Math.round((b - a) / 86400000);
}

function dateKey(date) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function fmtShort(date) {
  return date.getDate() + ' ' + MONTHS_SHORT[date.getMonth()];
}

function fmtLong(date) {
  return date.getDate() + ' ' + MONTHS_FR[date.getMonth()] + ' ' + date.getFullYear();
}

function money(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return v.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' €';
}

function colorFor(index) {
  return PALETTE[index % PALETTE.length];
}

function cityIndexById(id) {
  return state.cities.findIndex(c => c.id === id);
}

function getPass() {
  return PASSES.find(p => p.id === state.passId) || PASSES[2];
}

/* ================= Calcul de l'itinéraire ================= */

// Modèle de dates :
// - Le réglage « Départ le » = date de départ de la ville de résidence (premier trajet).
// - Chaque ville a une date d'arrivée et une date de départ (épinglées, ou calculées) :
//   arrivée le 15, départ le 17 => 2 jours de visite (15 et 16), le 17 est le jour de départ.
// - Un trajet ne prend jamais un jour dédié en plus du séjour :
//   - trajet de jour : on part le matin et on arrive le jour même ; l'arrivée
//     est le premier jour de visite (le trajet est inclus dans ce premier jour) ;
//   - train de nuit : il part le soir du DERNIER jour de visite de la ville
//     précédente et on arrive le lendemain matin, qui est le premier jour de
//     visite de la ville suivante (règle 19 h : 1 seul jour de pass consommé).
//   Le calendrier montre le chevauchement trajet / séjour sur ces dates.
function computeSchedule() {
  const segments = [];
  const issues = [];
  let passDaysUsed = 0;
  let extraCost = 0;
  let resCost = 0;
  let homeDays = 0;
  let stayBudget = 0;
  let missingCoords = 0;
  const start = parseDate(state.startDate);
  let cursor = start ? new Date(start) : null; // date de départ du prochain trajet
  let lastArrival = null; // date d'arrivée dans la ville précédente

  state.cities.forEach((city, i) => {
    const t = city.travelTo || { mode: 'pass', price: 0, travelDays: 1, night: false, reservation: false, resPrice: 0, homeCountry: false };
    const night = !!t.night;
    const travelDays = Math.max(1, parseInt(t.travelDays, 10) || 1);

    // ----- Trajet vers cette ville -----
    let arrival = null;
    let travelStart = null;
    if (cursor) {
      if (night) {
        // Départ le soir : le jour de départ de la résidence au 1er trajet,
        // sinon la veille de l'arrivée (le dernier jour de visite précédent).
        let earliestStart;
        if (i === 0) {
          earliestStart = new Date(cursor);
        } else if (lastArrival && addDays(cursor, -1) < lastArrival) {
          earliestStart = new Date(lastArrival);
        } else {
          earliestStart = addDays(cursor, -1);
        }
        if (city.arrival) {
          arrival = parseDate(city.arrival);
          const minArrival = addDays(earliestStart, 1);
          if (arrival < minArrival) {
            issues.push('Arrivée à ' + city.name + ' le ' + fmtShort(arrival)
              + ' impossible : le train de nuit ne peut partir qu\u2019après le ' + fmtShort(earliestStart) + ' au soir.');
            arrival = minArrival;
          }
          // Le train de nuit part la veille de l'arrivée
          travelStart = addDays(arrival, -1) < earliestStart ? new Date(earliestStart) : addDays(arrival, -1);
        } else {
          travelStart = new Date(earliestStart);
          arrival = addDays(travelStart, 1);
        }
      } else {
        // Trajet de jour : départ le matin, arrivée le jour même (ou après
        // plusieurs jours) ; l'arrivée est le premier jour de visite.
        travelStart = new Date(cursor);
        const autoArrival = addDays(travelStart, travelDays - 1);
        if (city.arrival) {
          arrival = parseDate(city.arrival);
          if (arrival < travelStart) {
            issues.push('Arrivée à ' + city.name + ' le ' + fmtShort(arrival)
              + ' avant le départ le ' + fmtShort(travelStart) + ' : dates incohérentes.');
            arrival = travelStart;
          }
        } else {
          arrival = autoArrival;
        }
      }
    }
    const travelSpan = travelStart && arrival ? diffDays(travelStart, arrival) : 0;
    const passCost = t.mode === 'pass' ? Math.max(1, travelSpan) : 0;
    if (t.mode === 'pass') {
      passDaysUsed += passCost;
      if (t.homeCountry) homeDays += passCost;
    } else {
      extraCost += Number(t.price) || 0;
    }
    if (t.reservation) resCost += Number(t.resPrice) || 0;
    if (city.lat == null || city.lon == null) missingCoords++;

    const travel = {
      type: 'travel', cityIndex: i, city, mode: t.mode, night,
      days: travelSpan, passDays: passCost,
      price: t.mode === 'off' ? (Number(t.price) || 0) : 0,
      reservation: !!t.reservation, resPrice: t.reservation ? (Number(t.resPrice) || 0) : 0,
      homeCountry: !!t.homeCountry
    };
    if (travelStart && arrival) {
      travel.start = travelStart;
      travel.end = addDays(travelStart, travelSpan - 1);
      travel.arrival = new Date(arrival);
    }
    segments.push(travel);

    // ----- Séjour dans cette ville -----
    let departure = null;
    if (arrival) {
      const autoDeparture = addDays(arrival, Math.max(0, parseInt(city.days, 10) || 0));
      if (city.departure) {
        departure = parseDate(city.departure);
        if (departure < arrival) {
          issues.push('Départ de ' + city.name + ' le ' + fmtShort(departure)
            + ' avant l\u2019arrivée le ' + fmtShort(arrival) + ' : dates incohérentes.');
          departure = autoDeparture;
        }
      } else {
        departure = autoDeparture;
      }
    }
    const stayDays = arrival && departure ? diffDays(arrival, departure)
      : Math.max(0, parseInt(city.days, 10) || 0);
    const cityBudget = ((Number(city.lodging) || 0) + (Number(city.food) || 0)) * stayDays;
    stayBudget += cityBudget;
    const stay = { type: 'stay', cityIndex: i, city, days: stayDays, budget: cityBudget };
    if (arrival && departure) {
      stay.start = new Date(arrival);
      stay.end = addDays(arrival, stayDays - 1);
    }
    segments.push(stay);
    if (departure) cursor = new Date(departure);
    if (arrival) lastArrival = new Date(arrival);
  });

  const totals = {
    passDaysUsed, extraCost, resCost, homeDays, stayBudget, missingCoords, issues,
    tripDays: 0, endDate: null
  };
  if (start && cursor && state.cities.length) {
    totals.endDate = new Date(cursor); // date de départ de la dernière ville
    totals.tripDays = diffDays(start, cursor) + 1;
  }
  return { segments, totals };
}

// Nombre de jours de pass autorisés dans le pays de résidence
// (1 jour aller + 1 jour retour sur un pass global).
const HOME_COUNTRY_ALLOWANCE = 2;

/* ================= Carte (Leaflet) ================= */

let map = null;
let markersLayer = null;
let routeLine = null;
let placementCityId = null;
let lastFitSignature = '';

function initMap() {
  const container = $('#map');
  if (!window.L) {
    container.innerHTML = '<p class="cal-hint">Carte indisponible hors ligne : Leaflet doit être chargé depuis unpkg.com.</p>';
    return;
  }
  map = L.map(container, { scrollWheelZoom: true }).setView([50.2, 9.5], 4);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);
  markersLayer = L.layerGroup().addTo(map);
  map.on('click', onMapClick);
}

function onMapClick(e) {
  if (!placementCityId) return;
  const city = state.cities.find(c => c.id === placementCityId);
  if (city) {
    city.lat = Math.round(e.latlng.lat * 10000) / 10000;
    city.lon = Math.round(e.latlng.lng * 10000) / 10000;
  }
  placementCityId = null;
  $('#map').classList.remove('placing');
  hideMapMsg();
  renderAll();
}

function showMapMsg(text) {
  const el = $('#map-msg');
  el.textContent = text;
  el.hidden = false;
}
function hideMapMsg() {
  $('#map-msg').hidden = true;
}

function renderMap(schedule) {
  if (!map) return;
  markersLayer.clearLayers();
  if (routeLine) { map.removeLayer(routeLine); routeLine = null; }

  const home = state.homeCity;
  const base = home ? 2 : 1;
  const placed = [];

  if (home && home.lat != null && home.lon != null) {
    placed.push([home.lat, home.lon]);
    const marker = L.marker([home.lat, home.lon], {
      draggable: true,
      icon: L.divIcon({
        className: 'city-pin',
        html: '<span style="background:#475569">1</span>',
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      })
    });
    marker.bindPopup('<strong>1. ' + escapeHtml(home.name) + '</strong><br><small>Ville de résidence — départ</small>');
    marker.on('dragend', (e) => {
      const ll = e.target.getLatLng();
      home.lat = Math.round(ll.lat * 10000) / 10000;
      home.lon = Math.round(ll.lng * 10000) / 10000;
      save();
    });
    markersLayer.addLayer(marker);
  }

  state.cities.forEach((city, i) => {
    if (city.lat == null || city.lon == null) return;
    placed.push([city.lat, city.lon]);
    const num = base + i;
    const color = colorFor(i);
    const marker = L.marker([city.lat, city.lon], {
      draggable: true,
      icon: L.divIcon({
        className: 'city-pin',
        html: '<span style="background:' + color + '">' + num + '</span>',
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      })
    });
    marker.bindPopup('<strong>' + num + '. ' + escapeHtml(city.name) + '</strong>'
      + (city.country ? '<br><small>' + escapeHtml(city.country) + '</small>' : ''));
    marker.on('dragend', (e) => {
      const ll = e.target.getLatLng();
      city.lat = Math.round(ll.lat * 10000) / 10000;
      city.lon = Math.round(ll.lng * 10000) / 10000;
      save();
    });
    markersLayer.addLayer(marker);
  });

  if (placed.length > 1) {
    routeLine = L.polyline(placed, { color: '#475569', weight: 2, dashArray: '6 8' }).addTo(map);
  }

  const signature = JSON.stringify([
    home ? [home.name, home.lat, home.lon] : null,
    ...state.cities.map(c => [c.id, c.lat, c.lon])
  ]);
  if (placed.length && signature !== lastFitSignature) {
    map.fitBounds(L.latLngBounds(placed).pad(0.15));
    lastFitSignature = signature;
  }
}

function armPlacement(cityId) {
  if (!map) {
    showMapMsg('La carte n\u2019est pas disponible (Leaflet non chargé, probablement hors ligne).');
    return;
  }
  placementCityId = cityId;
  $('#map').classList.add('placing');
  showMapMsg('Clique sur la carte pour placer la ville (ou glisse son repère plus tard pour ajuster).');
  map.getContainer().scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ================= Géocodage ================= */

function findLocalCity(name) {
  const n = normalize(name);
  return CITIES.find(c => normalize(c.name) === n) || null;
}

async function geocode(name) {
  const local = findLocalCity(name);
  if (local) return { name: local.name, country: local.country, lat: local.lat, lon: local.lon };
  try {
    const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=fr&q='
      + encodeURIComponent(name);
    const res = await fetch(url);
    const json = await res.json();
    if (Array.isArray(json) && json.length) {
      return { name: name, country: '', lat: parseFloat(json[0].lat), lon: parseFloat(json[0].lon) };
    }
  } catch (e) { /* pas de réseau : on laisse les coordonnées vides */ }
  return null;
}

/* ================= Rendus ================= */

function renderSettings() {
  $('#trip-name').value = state.tripName;
  $('#start-date').value = state.startDate || '';
  $('#home-city').value = state.homeCity ? state.homeCity.name : '';
  const sel = $('#pass-select');
  sel.innerHTML = PASSES.map(p =>
    '<option value="' + p.id + '"' + (p.id === state.passId ? ' selected' : '') + '>' + p.label + '</option>'
  ).join('');
  $('#pass-price').value = state.passPrice;

  const countries = [...new Set(CITIES.map(c => c.country))].sort((a, b) => a.localeCompare(b, 'fr'));
  const home = $('#home-country');
  home.innerHTML = countries.map(c =>
    '<option value="' + escapeHtml(c) + '"' + (c === state.homeCountry ? ' selected' : '') + '>' + escapeHtml(c) + '</option>'
  ).join('');
  if (countries.indexOf(state.homeCountry) === -1) {
    home.insertAdjacentHTML('afterbegin', '<option selected>' + escapeHtml(state.homeCountry) + '</option>');
  }
}

function renderCountdown(schedule) {
  const pass = getPass();
  const el = $('#countdown');
  let used, limit, label, sub;

  if (pass.kind === 'flexi') {
    used = schedule.totals.passDaysUsed;
    limit = pass.days;
    label = 'jours de pass restants';
    sub = used + ' / ' + limit + ' utilisés (flexi)';
  } else {
    used = schedule.totals.tripDays;
    limit = pass.days;
    label = 'jours de pass restants';
    sub = used + ' / ' + limit + ' jours de voyage (continu)';
  }

  const remaining = limit - used;
  el.classList.toggle('over', remaining < 0);
  el.innerHTML =
    '<span class="big">' + remaining + '</span>'
    + '<span class="cd-label"><span>' + label + '</span>'
    + '<progress max="' + limit + '" value="' + Math.min(used, limit) + '"></progress>'
    + '<span class="cd-sub">' + sub + '</span></span>';
}

function renderCityList(schedule) {
  const list = $('#city-list');
  $('#city-count').textContent = state.cities.length
    ? '(' + state.cities.length + ' ville' + (state.cities.length > 1 ? 's' : '') + ')' : '';

  const home = state.homeCity;
  const base = home ? 2 : 1;

  if (!state.cities.length && !home) {
    list.innerHTML = '<li class="cal-hint" style="padding:10px 4px">Aucune ville pour l\u2019instant. Ajoute ta première étape au-dessus.</li>';
    return;
  }

  let html = '';
  if (home) {
    html += '<li class="city-card home-card" style="--city:#475569">'
      + '<div class="city-main">'
      + '<span class="city-index" style="background:#475569">1</span>'
      + '<div class="city-id">'
      + '<strong>' + escapeHtml(home.name) + '</strong>'
      + (home.country ? '<small>' + escapeHtml(home.country) + '</small>' : '')
      + '<span class="city-dates">Ville de résidence — point de départ'
      + (home.lat == null ? ' · position inconnue' : '') + '</span>'
      + '</div>'
      + '<span class="home-tag">Résidence</span>'
      + '</div></li>';
  }

  html += state.cities.map((city, i) => {
    const t = city.travelTo || { mode: 'pass', price: 0, travelDays: 1, night: false, reservation: false, resPrice: 0, homeCountry: false };
    const stay = schedule.segments[2 * i + 1];

    let datesLine = '';
    if (stay && stay.start) {
      const dep = addDays(stay.start, stay.days);
      datesLine = 'Arrivée : ' + fmtShort(stay.start) + ' · Départ : ' + fmtShort(dep)
        + ' · ' + stay.days + (stay.days > 1 ? ' jours' : ' jour') + ' sur place';
    }
    if (stay && stay.budget > 0) datesLine += ' · Séjour ~' + money(stay.budget);

    const arrivalVal = city.arrival || (stay && stay.start ? dateKey(stay.start) : '');
    const departureVal = city.departure || (stay && stay.start ? dateKey(addDays(stay.start, stay.days)) : '');
    const missing = (city.lat == null || city.lon == null);
    return (
      '<li class="city-card ' + (t.mode === 'off' ? 'card-off' : 'card-not-off')
      + (t.reservation ? ' card-res' : '') + '" draggable="true" style="--city:' + colorFor(i) + '" data-id="' + city.id + '">'
      + '<div class="city-main">'
      + '<span class="city-index" style="background:' + colorFor(i) + '">' + (base + i) + '</span>'
      + '<div class="city-id">'
      + '<strong>' + escapeHtml(city.name) + '</strong>'
      + (city.country ? '<small>' + escapeHtml(city.country) + '</small>' : '')
      + (datesLine ? '<span class="city-dates">' + escapeHtml(datesLine) + '</span>' : '')
      + '</div>'
      + '<div class="city-actions">'
      + '<button type="button" class="btn" data-act="up" title="Monter"' + (i === 0 ? ' disabled' : '') + '>↑</button>'
      + '<button type="button" class="btn" data-act="down" title="Descendre"' + (i === state.cities.length - 1 ? ' disabled' : '') + '>↓</button>'
      + '<button type="button" class="btn btn-danger" data-act="del" title="Supprimer">✕</button>'
      + '</div></div>'
      + '<div class="city-fields">'
      + '<div class="fields-group">'
      + '<span class="group-title">Séjour</span>'
      + '<label>Arrivée <input type="date" data-f="arrival" value="' + arrivalVal + '"></label>'
      + '<label>Départ <input type="date" data-f="departure" value="' + departureVal + '"></label>'
      + '<label>Héberg. <input type="number" min="0" step="1" data-f="lodging" value="' + (Number(city.lodging) || 0) + '"> €/nuit</label>'
      + '<label>Repas <input type="number" min="0" step="1" data-f="food" value="' + (Number(city.food) || 0) + '"> €/jour</label>'
      + '</div>'
      + '<div class="fields-group">'
      + '<span class="group-title">Trajet</span>'
      + '<label><select data-f="mode">'
      + '<option value="pass"' + (t.mode !== 'off' ? ' selected' : '') + '>Avec le pass</option>'
      + '<option value="off"' + (t.mode === 'off' ? ' selected' : '') + '>Hors pass</option>'
      + '</select></label>'
      + '<label class="off-only">Prix <input type="number" min="0" step="0.01" data-f="price" value="' + (Number(t.price) || 0) + '"> €</label>'
      + '<label class="checkbox"><input type="checkbox" data-f="night"' + (t.night ? ' checked' : '') + '> Train de nuit</label>'
      + '<label class="checkbox pass-only"><input type="checkbox" data-f="homeCountry"' + (t.homeCountry ? ' checked' : '') + '> ' + escapeHtml(state.homeCountry || 'Pays de résidence') + '</label>'
      + '<label class="checkbox"><input type="checkbox" data-f="reservation"' + (t.reservation ? ' checked' : '') + '> Réservation</label>'
      + '<label class="res-only">Frais <input type="number" min="0" step="0.01" data-f="resPrice" value="' + (Number(t.resPrice) || 0) + '"> €</label>'
      + (missing
        ? '<span class="badge-missing">Position inconnue <button type="button" class="btn btn-small" data-act="place">Placer sur la carte</button></span>'
        : '')
      + '</div></div></li>'
    );
  }).join('');
  list.innerHTML = html;
}

function renderCalendar(schedule) {
  const el = $('#calendar');
  const start = parseDate(state.startDate);
  const { totals } = schedule;

  if (!start) {
    el.innerHTML = '<p class="cal-hint">Choisis une date de départ (en haut) pour voir le calendrier du voyage.</p>';
    return;
  }
  if (!totals.tripDays) {
    el.innerHTML = '<p class="cal-hint">Ajoute des villes pour construire le calendrier.</p>';
    return;
  }

  // Chaque date peut porter : un séjour (fond coloré) + des pastilles de
  // trajet en chevauchement (train de nuit le soir, arrivée le matin...).
  const dayMap = new Map();
  const dayEntry = (d) => {
    const key = dateKey(d);
    let e = dayMap.get(key);
    if (!e) { e = { stay: null, dep: false, travel: null, pills: [] }; dayMap.set(key, e); }
    return e;
  };

  schedule.segments.forEach(seg => {
    if (seg.type !== 'stay' || !seg.start || seg.days <= 0) return;
    for (let k = 0; k < seg.days; k++) {
      dayEntry(addDays(seg.start, k)).stay = seg;
    }
  });

  // Le jour de départ de la dernière ville (retour) lui appartient
  if (totals.endDate) {
    let lastStay = null;
    for (let j = schedule.segments.length - 1; j >= 0; j--) {
      if (schedule.segments[j].type === 'stay') { lastStay = schedule.segments[j]; break; }
    }
    if (lastStay) {
      const e = dayEntry(totals.endDate);
      e.stay = e.stay || lastStay;
      e.dep = true;
    }
  }

  schedule.segments.forEach(seg => {
    if (seg.type !== 'travel' || !seg.start || !seg.arrival) return;
    const span = diffDays(seg.start, seg.arrival);
    const mark = (d, kind) => {
      const e = dayEntry(d);
      if (kind === 'arrival') {
        // Le matin de l'arrivée : pastille sur le premier jour de visite
        if (e.stay) {
          e.pills.push({
            text: span === 0 && !seg.night ? 'trajet · arrivée' : 'arrivée',
            cls: 'pill-arr'
          });
        }
      } else if (!e.stay) {
        // Date dédiée au trajet (premier trajet depuis la résidence, longue distance)
        e.travel = seg;
      } else {
        // Chevauchement : le trajet partage la date avec un séjour
        e.pills.push({ text: seg.night ? 'train de nuit' : 'trajet', cls: seg.night ? 'pill-night' : (seg.mode === 'pass' ? 'pill-pass' : 'pill-off') });
      }
    };
    if (seg.night) {
      mark(seg.start, 'evening');
      for (let k = 1; k < span; k++) mark(addDays(seg.start, k), 'full');
    } else if (span >= 1) {
      for (let k = 0; k < span; k++) mark(addDays(seg.start, k), 'full');
    }
    mark(seg.arrival, 'arrival');
  });

  const end = totals.endDate;
  const today = new Date();
  const todayKey = dateKey(today);

  let html = '';
  let m = new Date(start.getFullYear(), start.getMonth(), 1);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
  let guard = 0;
  while (m <= endMonth && guard < 24) {
    html += '<div class="cal-month"><h3>' + MONTHS_FR[m.getMonth()] + ' ' + m.getFullYear() + '</h3><div class="cal-grid">';
    html += ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']
      .map(d => '<div class="cal-dow">' + d + '</div>').join('');

    const firstDow = (m.getDay() + 6) % 7; // lundi = 0
    for (let b = 0; b < firstDow; b++) html += '<div class="cal-day cal-empty"></div>';

    const nbDays = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= nbDays; day++) {
      const d = new Date(m.getFullYear(), m.getMonth(), day, 12);
      const key = dateKey(d);
      const entry = dayMap.get(key);
      if (!entry) {
        html += '<div class="cal-day cal-empty"><span class="d">' + day + '</span></div>';
        continue;
      }
      let cls, tint = '', lbl, pills = '';
      if (entry.travel) {
        const seg = entry.travel;
        cls = seg.mode === 'pass' ? 'cal-travel-pass' : 'cal-travel-off';
        lbl = seg.mode === 'pass' ? 'Trajet (pass' + (seg.night ? ', nuit' : '') + ')'
          : 'Trajet hors pass' + (seg.price ? ' (' + money(seg.price) + ')' : '');
        if (seg.reservation) {
          lbl += seg.resPrice ? ' · rés. ' + money(seg.resPrice) : ' · rés.';
        }
      } else {
        const seg = entry.stay;
        cls = 'cal-stay';
        tint = ' style="background:' + colorFor(seg.cityIndex) + '22"';
        lbl = entry.dep
          ? seg.city.name + ' (départ)'
          : seg.city.name + (seg.days > 1 ? ' (' + seg.days + ' j)' : '');
      }
      entry.pills.forEach(p => {
        pills += '<span class="cal-pill ' + p.cls + '">' + escapeHtml(p.text) + '</span>';
      });
      html += '<div class="cal-day ' + cls + (key === todayKey ? ' cal-today' : '') + '"' + tint + '>'
        + '<span class="d">' + day + '</span>'
        + '<span class="pday">J' + (diffDays(start, d) + 1) + '</span>'
        + '<span class="lbl">' + escapeHtml(lbl) + '</span>'
        + pills
        + '</div>';
    }
    html += '</div></div>';
    m = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    guard++;
  }
  el.innerHTML = html;
}

const DOW_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
function fmtDowShort(date) {
  return DOW_SHORT[(date.getDay() + 6) % 7] + ' ' + fmtShort(date);
}

function renderTimeline(schedule) {
  const el = $('#timeline');
  const start = parseDate(state.startDate);
  if (!start) {
    el.innerHTML = '<p class="cal-hint">Choisis une date de départ pour voir le déroulé jour par jour.</p>';
    return;
  }
  if (!schedule.totals.tripDays) {
    el.innerHTML = '<p class="cal-hint">Ajoute des villes pour construire le déroulé.</p>';
    return;
  }

  function rowFor(from, to, bar, what) {
    const d1 = diffDays(start, from) + 1;
    const d2 = diffDays(start, to) + 1;
    const when = '<div class="tl-when"><b>J' + d1 + (d2 > d1 ? ' – J' + d2 : '') + '</b>'
      + '<small>' + fmtDowShort(from) + (d2 > d1 ? ' → ' + fmtDowShort(to) : '') + '</small></div>';
    return '<div class="tl-row">' + when
      + '<div class="tl-bar" style="background:' + bar + '"></div>'
      + '<div class="tl-what">' + what + '</div></div>';
  }

  const rows = [];
  let lastStayEnd = null;

  schedule.segments.forEach(seg => {
    let what, bar, from, to;
    if (seg.type === 'travel') {
      if (seg.days > 0) { from = seg.start; to = seg.end; }
      else if (seg.arrival) { from = seg.arrival; to = seg.arrival; }
      else return;
      const origin = seg.cityIndex === 0
        ? (state.homeCity ? state.homeCity.name : 'Départ')
        : state.cities[seg.cityIndex - 1].name;
      bar = seg.mode === 'pass' ? '#2563eb' : '#d97706';
      let tags = '';
      if (seg.mode === 'pass') tags += '<span class="tag tag-pass">pass</span>';
      else tags += '<span class="tag tag-off">hors pass' + (seg.price ? ' ' + money(seg.price) : '') + '</span>';
      if (seg.night) tags += '<span class="tag tag-night">train de nuit</span>';
      if (seg.reservation) tags += '<span class="tag tag-res">rés.' + (seg.resPrice ? ' ' + money(seg.resPrice) : '') + '</span>';
      if (seg.homeCountry && seg.mode === 'pass') {
        tags += '<span class="tag tag-home">' + escapeHtml(state.homeCountry) + '</span>';
      }
      what = 'Trajet <strong>' + escapeHtml(origin) + ' → ' + escapeHtml(seg.city.name) + '</strong>' + tags;
    } else {
      if (seg.days <= 0 || !seg.start) return;
      from = seg.start; to = seg.end;
      lastStayEnd = to;
      bar = colorFor(seg.cityIndex);
      let tags = '<span class="tag tag-days">' + seg.days + (seg.days > 1 ? ' jours' : ' jour') + '</span>';
      if (seg.budget > 0) tags += '<span class="tag tag-days">séjour ~' + money(seg.budget) + '</span>';
      what = '<strong>Visite · ' + escapeHtml(seg.city.name) + '</strong>' + tags;
    }
    rows.push(rowFor(from, to, bar, what));
  });

  // Départ de la dernière ville (jour du retour)
  const end = schedule.totals.endDate;
  const lastCity = state.cities[state.cities.length - 1];
  if (end && lastCity && (!lastStayEnd || end > lastStayEnd)) {
    rows.push(rowFor(end, end, '#475569',
      '<strong>Départ de ' + escapeHtml(lastCity.name) + '</strong>'
      + '<span class="tag tag-home">retour</span>'));
  }

  el.innerHTML = '<div class="timeline">' + rows.join('') + '</div>';
}

function renderSummary(schedule) {
  const el = $('#summary');
  const pass = getPass();
  const { totals, segments } = schedule;
  const start = parseDate(state.startDate);
  const warnings = [];

  const base = state.homeCity ? 2 : 1;
  const chips = (state.homeCity
    ? '<span class="route-chip"><span class="route-dot" style="background:#475569">1</span>'
    + escapeHtml(state.homeCity.name) + '</span>'
    + (state.cities.length ? '<span class="route-arrow">→</span>' : '')
    : '')
    + state.cities.map((c, i) => {
      const stay = schedule.segments[2 * i + 1];
      const d = stay ? stay.days : (c.days || 0);
      return '<span class="route-chip"><span class="route-dot" style="background:' + colorFor(i) + '">' + (base + i) + '</span>'
        + escapeHtml(c.name) + ' · ' + d + ' j</span>';
    }).join('<span class="route-arrow">→</span>');

  let tripText, datesText;
  if (start && totals.tripDays) {
    tripText = totals.tripDays + ' jour' + (totals.tripDays > 1 ? 's' : '');
    datesText = fmtLong(start) + ' → ' + fmtLong(totals.endDate);
  } else {
    tripText = '—';
    datesText = 'Choisis une date de départ';
  }

  // Validité flexi : 1 mois après le premier jour de pass utilisé
  let validityText;
  if (pass.kind === 'flexi') {
    const firstPassDay = segments.find(s => s.type === 'travel' && s.mode === 'pass' && s.start);
    validityText = firstPassDay
      ? 'Valide jusqu\u2019au ' + fmtLong(addMonths(firstPassDay.start, 1))
      : '1 mois à partir du 1er trajet';
    if (firstPassDay && totals.endDate && totals.endDate > addMonths(firstPassDay.start, 1)) {
      warnings.push('La fin du voyage dépasse la validité d\u2019un mois du pass (jusqu\u2019au '
        + fmtLong(addMonths(firstPassDay.start, 1)) + ').');
    }
    if (totals.passDaysUsed > pass.days) {
      warnings.push('Trop de jours de pass utilisés : ' + totals.passDaysUsed + ' / ' + pass.days
        + ' (+' + (totals.passDaysUsed - pass.days) + ').');
    }
  } else {
    validityText = 'Jours consécutifs';
    if (totals.tripDays > pass.days) {
      warnings.push('L\u2019itinéraire dure ' + totals.tripDays + ' jours mais le pass couvre '
        + pass.days + ' jours : ' + (totals.tripDays - pass.days) + ' jour(s) hors pass.');
    }
  }

  // Règle des 2 jours dans le pays de résidence (pass global)
  if (totals.homeDays > HOME_COUNTRY_ALLOWANCE) {
    warnings.push('Pass global : ' + HOME_COUNTRY_ALLOWANCE + ' jours de trajets maximum dans ton pays de résidence ('
      + escapeHtml(state.homeCountry) + '), tu en utilises ' + totals.homeDays + '.');
  }

  if (totals.missingCoords) {
    warnings.push(totals.missingCoords + ' ville(s) sans position : la carte est incomplète (bouton « Placer sur la carte »).');
  }
  totals.issues.forEach(msg => warnings.push(escapeHtml(msg)));
  if (!state.startDate) {
    warnings.unshift('Renseigne la date de départ pour activer le calendrier.');
  }

  const totalCost = (Number(state.passPrice) || 0) + totals.extraCost + totals.resCost + totals.stayBudget;

  const infoHome = totals.homeDays > 0 && totals.homeDays <= HOME_COUNTRY_ALLOWANCE;

  el.innerHTML =
    '<div class="sum-route">' + (chips || '<span class="cal-hint">Itinéraire vide.</span>') + '</div>'
    + '<div class="sum-grid">'
    + sumItem('Durée totale', tripText, datesText)
    + sumItem('Jours de pass', totals.passDaysUsed + ' / ' + pass.days,
        pass.kind === 'flexi' ? 'flexi · ' + validityText : validityText)
    + sumItem(state.homeCountry, totals.homeDays + ' / ' + HOME_COUNTRY_ALLOWANCE,
        'jours de trajets avec le pass dans ton pays de résidence')
    + sumItem('Trajets hors pass', money(totals.extraCost), 'à réserver séparément')
    + sumItem('Réservations obligatoires', money(totals.resCost), 'TGV, trains en Italie/Espagne, trains de nuit…')
    + sumItem('Budget séjour', money(totals.stayBudget), 'hébergement + repas (estimation)')
    + sumItem('Coût total estimé', money(totalCost),
        'pass ' + money(state.passPrice) + ' + hors pass ' + money(totals.extraCost)
        + ' + réservations ' + money(totals.resCost) + ' + séjour ' + money(totals.stayBudget))
    + '</div>'
    + (warnings.length
      ? '<ul class="warn-list">' + warnings.map((w, i) =>
          '<li class="' + (i === 0 && !state.startDate ? 'hint' : '') + '">' + w + '</li>').join('') + '</ul>'
      : '<ul class="warn-list"><li class="info">Aucun problème détecté.</li></ul>')
    + (infoHome
      ? '<ul class="warn-list"><li class="info">Trajets dans ton pays de résidence : '
        + totals.homeDays + ' jour(s) de pass sur ' + HOME_COUNTRY_ALLOWANCE + ' autorisés.</li></ul>'
      : '');
}

function sumItem(k, v, s) {
  return '<div class="sum-item"><span class="k">' + k + '</span><br><span class="v">' + v + '</span>'
    + (s ? '<br><span class="s">' + s + '</span>' : '') + '</div>';
}

/* ================= Rendu dérivé (sans reconstruire la liste) ================= */

// Utilisé pendant la saisie dans la liste pour ne pas perdre le focus.
function renderDerived() {
  const schedule = computeSchedule();
  renderCountdown(schedule);
  renderCalendar(schedule);
  renderTimeline(schedule);
  renderSummary(schedule);
  renderMap(schedule);
  // Met à jour uniquement les lignes de dates dans les cartes existantes
  $('#city-list').querySelectorAll('.city-card').forEach(card => {
    if (!card.dataset.id) return;
    const i = cityIndexById(card.dataset.id);
    if (i < 0) return;
    const stay = schedule.segments[2 * i + 1];
    let line = '';
    if (stay && stay.start) {
      const dep = addDays(stay.start, stay.days);
      line = 'Arrivée : ' + fmtShort(stay.start) + ' · Départ : ' + fmtShort(dep)
        + ' · ' + stay.days + (stay.days > 1 ? ' jours' : ' jour') + ' sur place';
    }
    if (stay && stay.budget > 0) line += ' · Séjour ~' + money(stay.budget);
    const el = card.querySelector('.city-dates');
    if (el) el.textContent = line;
    else if (line) {
      const holder = card.querySelector('.city-id');
      holder.insertAdjacentHTML('beforeend', '<span class="city-dates">' + escapeHtml(line) + '</span>');
    }
  });
  save();
}

function renderAll() {
  const schedule = computeSchedule();
  renderCountdown(schedule);
  renderCityList(schedule);
  renderCalendar(schedule);
  renderTimeline(schedule);
  renderSummary(schedule);
  renderMap(schedule);
  save();
}

/* ================= Événements ================= */

// Barre de réglages
$('#trip-name').addEventListener('input', e => { state.tripName = e.target.value; save(); });
$('#start-date').addEventListener('change', e => { state.startDate = e.target.value || null; renderAll(); });
$('#home-country').addEventListener('change', e => { state.homeCountry = e.target.value; renderAll(); });

// Ville de résidence : point de départ du voyage (étape 1)
$('#home-city').addEventListener('change', async (e) => {
  const name = e.target.value.trim();
  if (!name) {
    state.homeCity = null;
    renderAll();
    return;
  }
  const geo = await geocode(name);
  if (geo) {
    state.homeCity = { name: geo.name, country: geo.country, lat: geo.lat, lon: geo.lon };
    if (geo.country) state.homeCountry = geo.country;
    renderSettings();
  } else {
    state.homeCity = { name: name, country: '', lat: null, lon: null };
    showMapMsg('Ville de résidence introuvable : « ' + name
      + ' » sera l\u2019étape 1, sans position sur la carte.');
  }
  renderAll();
});
$('#pass-select').addEventListener('change', e => {
  state.passId = e.target.value;
  const p = getPass();
  state.passPrice = p.price;
  $('#pass-price').value = p.price;
  renderAll();
});
$('#pass-price').addEventListener('input', e => {
  state.passPrice = Number(e.target.value) || 0;
  renderDerived();
});

// Formulaire d'ajout
$('#new-mode').addEventListener('change', e => {
  $('#add-city').querySelector('.off-only').hidden = e.target.value !== 'off';
  $('#new-home-country').closest('label').hidden = e.target.value === 'off';
});
$('#new-night').addEventListener('change', e => {
  if (e.target.checked) $('#new-travel-days').value = 1;
});

$('#add-city').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nameInput = $('#new-name');
  const name = nameInput.value.trim();
  if (!name) return;

  const btn = $('#add-btn');
  btn.disabled = true;
  btn.textContent = 'Recherche…';
  const geo = await geocode(name);
  btn.disabled = false;
  btn.textContent = 'Ajouter';

  const mode = $('#new-mode').value;
  const city = {
    id: uid(),
    name: geo ? geo.name : name,
    country: geo ? geo.country : '',
    lat: geo ? geo.lat : null,
    lon: geo ? geo.lon : null,
    arrival: null,
    departure: null,
    days: Math.max(0, parseInt($('#new-days').value, 10) || 0),
    lodging: Number($('#new-lodging').value) || 0,
    food: Number($('#new-food').value) || 0,
    travelTo: {
      mode: mode,
      price: mode === 'off' ? (Number($('#new-price').value) || 0) : 0,
      travelDays: Math.max(1, parseInt($('#new-travel-days').value, 10) || 1),
      night: $('#new-night').checked,
      reservation: $('#new-reservation').checked,
      resPrice: $('#new-reservation').checked ? (Number($('#new-res-price').value) || 0) : 0,
      homeCountry: mode === 'pass' && $('#new-home-country').checked
    }
  };
  state.cities.push(city);
  nameInput.value = '';
  nameInput.focus();

  const msg = $('#add-msg');
  if (!geo) {
    msg.textContent = 'Ville introuvable : « ' + name + ' » est ajoutée sans position. Utilise « Placer sur la carte » dans sa fiche.';
    msg.hidden = false;
    armPlacement(city.id);
  } else {
    msg.hidden = true;
  }
  renderAll();
});

// Édition directe dans la liste (champs), sans reconstruire le DOM
$('#city-list').addEventListener('input', e => {
  const card = e.target.closest('.city-card');
  if (!card) return;
  const city = state.cities.find(c => c.id === card.dataset.id);
  if (!city) return;
  const f = e.target.dataset.f;
  if (!f) return;
  if (f === 'lodging') city.lodging = Number(e.target.value) || 0;
  if (f === 'food') city.food = Number(e.target.value) || 0;
  if (f === 'price') city.travelTo.price = Number(e.target.value) || 0;
  if (f === 'resPrice') city.travelTo.resPrice = Number(e.target.value) || 0;
  renderDerived();
});

$('#city-list').addEventListener('change', e => {
  const card = e.target.closest('.city-card');
  if (!card) return;
  const city = state.cities.find(c => c.id === card.dataset.id);
  if (!city) return;
  const f = e.target.dataset.f;
  if (f === 'arrival') {
    city.arrival = e.target.value || null;
    renderAll();
  } else if (f === 'departure') {
    city.departure = e.target.value || null;
    renderAll();
  } else if (f === 'mode') {
    city.travelTo.mode = e.target.value;
    if (city.travelTo.mode !== 'off') city.travelTo.price = 0;
    card.classList.toggle('card-off', city.travelTo.mode === 'off');
    card.classList.toggle('card-not-off', city.travelTo.mode !== 'off');
    renderDerived();
  } else if (f === 'night') {
    city.travelTo.night = e.target.checked;
    if (e.target.checked) city.travelTo.travelDays = 1;
    renderAll();
  } else if (f === 'homeCountry') {
    city.travelTo.homeCountry = e.target.checked;
    renderDerived();
  } else if (f === 'reservation') {
    city.travelTo.reservation = e.target.checked;
    card.classList.toggle('card-res', e.target.checked);
    renderDerived();
  }
});

// Boutons des cartes (supprimer, monter, descendre, placer)
$('#city-list').addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const card = btn.closest('.city-card');
  const i = cityIndexById(card.dataset.id);
  if (i < 0) return;
  const act = btn.dataset.act;

  if (act === 'del') {
    state.cities.splice(i, 1);
    renderAll();
  } else if (act === 'up' && i > 0) {
    [state.cities[i - 1], state.cities[i]] = [state.cities[i], state.cities[i - 1]];
    renderAll();
  } else if (act === 'down' && i < state.cities.length - 1) {
    [state.cities[i + 1], state.cities[i]] = [state.cities[i], state.cities[i + 1]];
    renderAll();
  } else if (act === 'place') {
    armPlacement(state.cities[i].id);
  }
});

// Glisser-déposer pour réordonner
let draggedId = null;
$('#city-list').addEventListener('dragstart', e => {
  const card = e.target.closest('.city-card');
  if (!card || !card.dataset.id) return;
  draggedId = card.dataset.id;
  card.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  try { e.dataTransfer.setData('text/plain', draggedId); } catch (err) { /* IE */ }
});
$('#city-list').addEventListener('dragend', e => {
  const card = e.target.closest('.city-card');
  if (card) card.classList.remove('dragging');
  draggedId = null;
  $('#city-list').querySelectorAll('.city-card').forEach(c => c.classList.remove('drop-before', 'drop-after'));
});
$('#city-list').addEventListener('dragover', e => {
  const card = e.target.closest('.city-card');
  if (!card || !draggedId || card.dataset.id === draggedId) return;
  e.preventDefault();
  const rect = card.getBoundingClientRect();
  const before = e.clientY < rect.top + rect.height / 2;
  card.classList.toggle('drop-before', before);
  card.classList.toggle('drop-after', !before);
});
$('#city-list').addEventListener('drop', e => {
  const card = e.target.closest('.city-card');
  if (!card || !draggedId || card.dataset.id === draggedId) return;
  e.preventDefault();
  const from = cityIndexById(draggedId);
  let to = cityIndexById(card.dataset.id);
  if (from < 0 || to < 0) return;
  const rect = card.getBoundingClientRect();
  if (e.clientY >= rect.top + rect.height / 2) to++;
  if (to > from) to--;
  const [moved] = state.cities.splice(from, 1);
  state.cities.splice(to, 0, moved);
  draggedId = null;
  renderAll();
});

// Export / import / réinitialisation
$('#btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (state.tripName || 'interrail').replace(/[^\w\-]+/g, '_') + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
});

$('#btn-import').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !Array.isArray(data.cities)) throw new Error('format');
      state = normalizeCities(Object.assign(defaultState(), data));
      renderSettings();
      renderAll();
    } catch (err) {
      alert('Fichier invalide.');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

$('#btn-reset').addEventListener('click', () => {
  if (!confirm('Effacer tout l\u2019itinéraire ?')) return;
  try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
  state = defaultState();
  renderSettings();
  renderAll();
});

/* ================= Datalist ================= */

function fillDatalist() {
  const dl = $('#city-names');
  dl.innerHTML = CITIES.map(c =>
    '<option value="' + escapeHtml(c.name) + '">' + escapeHtml(c.country) + '</option>'
  ).join('');
}

/* ================= Démarrage ================= */

initMap();
fillDatalist();
renderSettings();
renderAll();
