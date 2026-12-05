const icons = {
  brand: '<path d="M3 11 12 5l9 6-3 2-6-4-6 4zM3 15l3 2 6-4 6 4 3-2M7 20l5-3 5 3"/>',
  route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
  sweep: '<path d="M4 6h13a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h13M4 6h.01m16 12h.01"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m12 12 7-7"/><circle cx="12" cy="12" r="1"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4 15v2c0 2 4 4 8 4s8-2 8-4v-2m-16 0 3 2m13-2-3 2"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 6m-2-6V5m0 6h6"/>',
  play: '<path d="m8 4 12 8-12 8z"/>', pause: '<path d="M9 5v14m6-14v14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5"/>',
  collapse: '<path d="M4 9h5V4m11 5h-5V4m0 16v-5h5M4 15h5v5"/>',
  warning: '<path d="M12 4 3 20h18zM12 10v4m0 3h.01"/>',
  check: '<path d="M9 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 13l3 3 5-5"/>',
  control: '<rect x="3" y="7" width="18" height="12" rx="4"/><path d="M8 10v6m-3-3h6m5-1h.01m2 3h.01"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  report: '<path d="M5 20h14V7l-4-4H5zM9 16v-3m3 3V9m3 7v-5"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  up: '<path d="m5 14 7-7 7 7"/>', down: '<path d="m5 10 7 7 7-7"/>',
  left: '<path d="m14 5-7 7 7 7"/>', right: '<path d="m10 5 7 7-7 7"/>'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const driveButtons = [...document.querySelectorAll('[data-drive]')];
const serviceChecks = [...document.querySelectorAll('[data-service]')];
const returnButtons = [...document.querySelectorAll('[data-return]')];
const {makeMission, preview, sample, initialObstacles, DT} = HarborSimulation;
const state = {mode: 'transit', start: {...sample.start}, goal: {...sample.goal}, zone: 'A',
  mission: null, pick: null, cursor: null, lidar: false, runCount: 0, nextId: 1, reportId: null,
  approved: false, history: new Map(), focusLidar: true};
const pages = {
  overview: ['Operations Overview', 'Plan and monitor a simulated cleanup mission in Dalian Bay Inner Basin.', 'Harbor Operations Map'],
  plan: ['Route Planning', 'Set transit waypoints or choose a zone for a parallel sweep.', 'Work Zones and Routes'],
  checks: ['Pre-launch Checks', 'Review the route and work area before starting the simulation.'],
  manual: ['Manual Control', 'Take the helm to steer R1 and operate its sorbent module.', 'Vessel Position'],
  recovery: ['Return & Maintenance', 'Send R1 to the service dock and complete its maintenance checklist.', 'Return Route'],
  report: ['Mission Report', 'Review simulated navigation outcomes, coverage, and the event log.'],
  focus: ['Live Operations', '', 'Local Operations Map']
};
const routePage = () => Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
let currentPage = routePage();
const canvas = ui['harbor-chart'];
const harborMapLabel = canvas.getAttribute('aria-label');
const draw = HarborChart.mount(canvas, point => {state.cursor = null; choose(point);});
const active = () => state.mission && ['running', 'paused'].includes(state.mission.phase);
const set = (key, text) => {ui[key].textContent = text;};
const pressed = (key, value) => ui[key].setAttribute('aria-pressed', String(value));
const coord = point => point ? `${point.x}, ${point.y} sim m` : 'Choose on map';
const elapsed = seconds => {
  const whole = Math.floor(seconds);
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
};
const boatModes = {
  GO: ['Underway', 'live'], CPA_YIELD: ['Yielding', 'caution'], BRAKE: ['Braking', 'caution'],
  HOLD: ['Holding', 'caution'], NO_PATH: ['No route', 'caution'], ARRIVED: ['Stopped', 'good'],
  COLLISION: ['Contact', 'error'], TIMEOUT: ['Time limit', 'error'], REJOIN: ['Rejoining route', 'caution'],
  MANUAL: ['Manual control', 'live'], EMERGENCY_STOP: ['Emergency stop', 'error']
};

let draftRoute = [], lanes = [], lastEvents = '', lastAction = '', lastRender = 0;
let focusOrigin = 'overview';
let focusDetour = false;
const eventCardHome = ui['mission-events'].parentElement;
const ready = () => state.mode === 'sweep' ? lanes.length > 0 : draftRoute.length > 1;
const editable = () => ['overview', 'plan'].includes(currentPage) && !active();
const canReturn = () => state.mission && !state.mission.returning && state.mission.phase !== 'failed';

function showPage() {
  const focus = currentPage === 'focus';
  document.body.classList.toggle('run-focus', focus);
  canvas.setAttribute('aria-label', focus
    ? 'Magnified operations map. Use the map or arrow keys and Enter to place an obstacle after selecting Place Floating Obstacle.'
    : harborMapLabel);
  const events = ui['mission-events'];
  if (focus && events.parentElement === eventCardHome) ui['sim-device'].after(events);
  else if (!focus && events.parentElement !== eventCardHome) eventCardHome.insertBefore(events, ui['preflight-list'].parentElement);
  for (const element of document.querySelectorAll('[data-pages]')) element.hidden = !element.dataset.pages.split(' ').includes(currentPage);
  for (const element of document.querySelectorAll('.sim-nav a')) {
    if (element.hash === `#${focus ? focusOrigin : currentPage}`) element.setAttribute('aria-current', 'page');
    else element.removeAttribute('aria-current');
  }
  const [title, description, mapTitle] = pages[currentPage];
  set('page-title', title);
  set('page-description', description);
  if (mapTitle) set('map-title', mapTitle);
}

function go(page) {
  if (routePage() !== page) location.hash = page;
  switchPage();
}

function switchPage() {
  let page = routePage();
  if (page === 'focus' && !state.mission) {
    page = 'overview';
    history.replaceState(null, '', '#overview');
  }
  if (page !== currentPage) {
    currentPage = page;
    state.pick = null;
    state.cursor = null;
    if (state.mission) state.mission.drive = null;
    window.scrollTo(0, 0);
  }
  showPage();
  refresh();
}

function updateDraft() {
  state.approved = false;
  lanes = state.mode === 'sweep' ? HarborChart.coverage(state.zone) : [];
  draftRoute = state.mode === 'transit' && state.start && state.goal ? preview(state.start, state.goal) : [];
}

function feedback(message = '') {
  set('feedback', message);
  set('focus-feedback', message);
}

function choose(raw) {
  if (state.pick === 'obstacle') {
    if (state.mission.addObstacle(raw)) {
      state.pick = null;
      feedback('Obstacle placed. Watch for a new route.');
    } else feedback('Choose water farther from the vessel, other obstacles, and waypoints.');
    refresh();
    return;
  }
  if (!editable()) return;
  if (state.mode === 'sweep') {
    const zone = HarborChart.zoneAt(raw);
    if (!zone) { feedback('Select a work zone marked A through E.'); return; }
    chooseZone(zone);
    return;
  }
  const point = {x: Math.round(raw.x), y: Math.round(raw.y)};
  if (!HarborChart.allowed(point, 1.6)) {
    feedback('Choose water inside the operating boundary and clear of the restricted channel.');
    return;
  }
  if (state.pick === 'goal') {
    if (Navigation.distance(point, state.start) < 3) { feedback('Choose a destination at least 3 sim m from the start.'); return; }
    state.goal = point;
    state.pick = null;
  } else {
    const pickingPair = !state.pick || !state.goal;
    state.start = point;
    if (pickingPair || Navigation.distance(point, state.goal) < 3) {
      state.goal = null;
      state.pick = 'goal';
    } else state.pick = null;
  }
  state.mission = null;
  feedback();
  updateDraft();
  refresh();
}

function chooseZone(zone) {
  if (!HarborChart.zones[zone] || !editable()) return;
  state.zone = zone;
  state.mission = null;
  state.pick = null;
  feedback();
  updateDraft();
  refresh();
}

function pick(kind) {
  state.pick = state.pick === kind ? null : kind;
  if (state.pick) canvas.focus();
  feedback();
  refresh();
}

function setPill(key, [message, tone = '']) {
  ui[key].className = `pill ${tone}`;
  set(key, message);
}

function controls() {
  const mission = state.mission;
  const busy = active();
  const sweep = state.mode === 'sweep';
  const focus = currentPage === 'focus';
  for (const button of modeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode));
    button.disabled = !!busy;
  }
  ui['transit-setup'].hidden = sweep;
  ui['sweep-setup'].hidden = !sweep;
  ui['pick-start'].disabled = !!busy;
  ui['pick-goal'].disabled = !!busy || !state.start;
  ui.zone.disabled = !!busy;
  ui.zone.value = state.zone;
  ui.traffic.disabled = !!busy;
  ui.inject.disabled = !busy;
  pressed('pick-start', state.pick === 'start');
  pressed('pick-goal', state.pick === 'goal');
  pressed('inject', state.pick === 'obstacle');
  pressed('focus-inject', state.pick === 'obstacle');
  ui['focus-inject'].disabled = !busy;
  pressed('lidar', focus ? state.focusLidar : state.lidar);
  ui['focus-view'].hidden = !mission;
  ui['focus-view'].firstElementChild.innerHTML = icon(focus ? 'collapse' : 'expand');
  set('focus-view-label', focus ? 'Exit Focus' : 'Focus on Run');
  ui['focus-run'].hidden = !focus || !busy;
  const action = mission?.phase === 'running' ? 'Pause Simulation' : mission?.phase === 'paused'
    ? 'Resume Simulation' : 'Review & Launch';
  if (lastAction !== action) {
    lastAction = action;
    ui['start-run'].innerHTML = `${icon(mission?.phase === 'running' ? 'pause' : 'play')}${action}`;
    ui['focus-run'].innerHTML = ui['start-run'].innerHTML;
  }
  ui['start-run'].disabled = !busy && !ready();
  set('mission-type', sweep ? 'Area sweep' : 'Transit');
  ui['sweep-key'].hidden = !focus || !sweep || !!mission?.returning;
  set('start-value', coord(state.start));
  set('goal-value', coord(state.goal));
  set('lanes', `${lanes.length} parallel sweep lanes`);
  const hint = {start: 'Choose a start point in open water.', goal: 'Choose a destination in open water.',
    obstacle: 'Click open water to place a floating obstacle.'}[state.pick];
  const terminal = mission?.phase === 'failed' ? mission.events[0]?.title : mission?.phase === 'finished'
    ? (mission.returning ? 'Service dock reached' : mission.result?.outcome) : null;
  ui['map-hint'].hidden = focus && !hint;
  set('hint-text', hint ?? terminal ?? (mission?.phase === 'paused' ? 'Simulation paused' : mission?.returning ? 'Navigating to the service dock'
    : busy ? 'Virtual sensor and navigation loop active' : currentPage === 'recovery' ? 'Start a mission before requesting return.'
    : currentPage === 'manual' ? 'Launch a mission to enable helm controls.' : sweep
      ? 'Select Zone A–E to preview sweep lanes.' : 'Click the map to set a new start and destination.'));
  for (const button of returnButtons) button.disabled = !canReturn();
  ui.stop.disabled = !busy;
  const commander = busy && !mission.returning;
  ui.takeover.disabled = !commander;
  ui.takeover.innerHTML = `${icon('control')}${mission?.manual ? 'Release Control' : 'Take Control'}`;
  ui.sorbent.disabled = !mission?.manual;
  ui.throttle.disabled = !mission?.manual;
  ui.throttle.value = mission?.throttle ?? 55;
  set('throttle-value', `${ui.throttle.value}%`);
  set('sorbent', mission?.sorbent ? 'Stop Adsorption' : 'Activate Adsorption');
  pressed('sorbent', !!mission?.sorbent);
  for (const button of driveButtons) {
    button.disabled = !mission?.manual || mission.phase !== 'running';
    button.setAttribute('aria-pressed', String(mission?.drive === button.dataset.drive));
  }
  setPill('manual-status', mission?.manual ? ['In control', 'live'] : ['Standby']);
  set('manual-help', mission?.manual ? 'Manual inputs run at 1× speed.' : commander
    ? 'Take control to suspend automatic navigation.' : 'Launch a mission to enable manual control.');
  const dockReady = mission?.returning && mission.phase === 'finished';
  ui.dock.disabled = !dockReady || !!mission.docked;
  for (const checkbox of serviceChecks) checkbox.disabled = !mission?.docked || mission.serviced;
  ui.service.disabled = !mission?.docked || mission.serviced || !serviceChecks.every(checkbox => checkbox.checked);
  setPill('dock-status', mission?.serviced ? ['Serviced', 'good'] : mission?.docked ? ['Docked', 'good']
    : dockReady ? ['At dock', 'good'] : mission?.returning && mission.phase === 'failed' ? ['Return stopped', 'error']
      : mission?.returning ? ['Returning', 'caution'] : ['Standby']);
  const pathLength = draftRoute.slice(1).reduce((sum, point, index) => sum + Navigation.distance(draftRoute[index], point), 0);
  set('plan-mission', sweep ? `Zone ${state.zone} sweep` : 'Point to point');
  set('plan-distance', sweep ? `${lanes.length} lanes` : draftRoute.length ? `${pathLength.toFixed(1)} sim m` : '—');
  ui.approval.disabled = !ready() || !!busy;
  ui.approval.checked = state.approved;
  ui.launch.disabled = !state.approved || !ready() || !!busy;
}

function renderEvents(container, events, precise = false) {
  container.replaceChildren(...events.map(event => {
    const li = document.createElement('li'), time = document.createElement('time');
    const div = document.createElement('div'), name = document.createElement('b'), description = document.createElement('p');
    li.className = event.tone ?? '';
    time.textContent = precise ? `${event.time.toFixed(1)} s` : elapsed(event.time);
    name.textContent = event.title; description.textContent = event.detail;
    div.append(name, description); li.append(time, div);
    return li;
  }));
}

function appendEvents(mission) {
  const events = mission?.events.slice(0, 4) ?? [{time: 0, title: state.mode === 'sweep' ? 'Sweep preview ready' : 'Transit route ready',
    detail: state.mode === 'sweep' ? 'Select a zone to update the planned lanes.' : 'Use the sample route or set your own waypoints.'}];
  const focus = currentPage === 'focus';
  const key = JSON.stringify([focus, events]);
  if (lastEvents === key) return;
  lastEvents = key;
  renderEvents(ui.events, events, focus);
}

function renderChecks() {
  if (currentPage !== 'checks') return;
  const checks = [
    ['Operating boundary', 'Schematic land, pier, and restricted-channel limits loaded.', true],
    ['Mission route', ready() ? 'The work zone and route are ready.' : 'Select valid waypoints or a work zone in Route Planning.', ready()],
    ['Virtual sensors', 'LiDAR and motion tracking will run inside the browser.', true],
    ['Operator review', state.approved ? 'The work zone and route have been acknowledged.' : 'Confirm the review below.', state.approved]
  ];
  ui['preflight-list'].innerHTML = checks.map(([title, detail, ok]) => `<div class="check-row"><span class="check-icon">${icon('check')}</span><div><h3>${title}</h3><p>${detail}</p></div><span class="pill ${ok ? 'good' : 'caution'}">${ok ? 'Ready' : 'Pending'}</span></div>`).join('');
}

function remember(mission = state.mission) {
  if (!mission?.result) return;
  state.history.set(mission.recordId, {...mission.result, id: mission.recordId, events: mission.events.slice(),
    docked: mission.docked, serviced: mission.serviced});
  if (state.history.size > 12) state.history.delete(state.history.keys().next().value);
}

function selectedReport() {
  if (state.reportId !== null && state.history.has(state.reportId)) return state.history.get(state.reportId);
  const mission = state.mission;
  if (mission) return state.history.get(mission.recordId) ?? {...mission.workResult('Mission in progress'), id: mission.recordId};
  return [...state.history.values()].at(-1);
}

let lastReport = '';
function renderReport() {
  remember();
  if (currentPage !== 'report') return;
  const report = selectedReport();
  const key = JSON.stringify([report, [...state.history.keys()]]);
  if (lastReport === key) return;
  lastReport = key;
  ui.export.disabled = !report;
  set('report-time', report ? elapsed(report.time) : '—');
  set('report-distance', report ? `${report.distance.toFixed(1)} m` : '—');
  set('report-replans', report?.replans ?? '—');
  set('report-yield', report ? `${report.yieldTime.toFixed(1)} s` : '—');
  set('work-summary-title', report?.zone ? `Zone ${report.zone} Sweep Summary` : 'Transit Summary');
  const rows = report?.lanes.map((lane, index) => `<div><span>Lane ${index + 1}</span><span class="pill ${lane === 'Complete' ? 'good' : lane === 'Skipped' ? 'caution' : ''}">${lane}</span></div>`).join('');
  ui['work-summary'].innerHTML = report ? `<div class="split"><h3>${report.outcome}</h3>${report.serviced ? '<span class="pill good">Serviced</span>' : ''}</div>${rows ? `<div class="report-rows">${rows}</div>` : ''}`
    : '<p class="muted">Launch a simulation to generate a mission report.</p>';
  const records = [...state.history.values()].reverse();
  ui['report-history'].innerHTML = records.length ? `<table class="history"><thead><tr><th>Mission</th><th>Mode</th><th>Outcome</th></tr></thead><tbody>${records.map(item => `<tr class="${item.id === report?.id ? 'selected' : ''}"><td><button type="button" class="btn" data-report-id="${item.id}">R1-${String(item.id).padStart(2, '0')}</button></td><td>${item.zone ? `Zone ${item.zone} sweep` : 'Transit'}</td><td>${item.outcome}</td></tr>`).join('')}</tbody></table>`
    : '<div class="card-body"><p class="muted">Completed or interrupted missions appear here.</p></div>';
  renderEvents(ui['report-events'], report?.events ?? [{time: 0, title: 'No mission events yet'}]);
}

function telemetry() {
  const mission = state.mission, sweep = state.mode === 'sweep';
  const boat = mission?.boat ?? (sweep ? lanes[0]?.[0] : state.start);
  const phase = mission?.phase;
  const focus = currentPage === 'focus' && !!mission;
  const status = {running: ['Simulation running', 'live'], paused: ['Simulation paused', 'caution'],
    finished: [mission?.returning ? 'Service dock reached' : mission?.skipped ? 'Sweep completed with gaps' : 'Mission complete', 'good'],
    failed: [mission?.events[0]?.title ?? 'Simulation stopped', 'error']}[phase] ?? ['Ready to simulate', 'good'];
  setPill('page-status', status);
  setPill('vessel-state', phase === 'paused' ? ['Paused', 'caution'] : boatModes[mission?.mode] ?? ['Standby']);
  set('elapsed', elapsed(mission?.time ?? 0));
  ui.speed.innerHTML = `${(phase === 'paused' ? 0 : Math.abs(mission?.boat.speed ?? 0)).toFixed(2)} <span>m/s</span>`;
  const focusSweep = focus && mission.zone && !mission.returning;
  set('replans-label', focusSweep ? 'Sweep lanes completed' : 'Route calculations');
  set('replans', focusSweep ? `${mission.coveredLanes.size} / ${mission.lanes.length}` : mission?.replans ?? 0);
  set('progress-label', mission?.returning ? 'Distance to dock' : focusSweep ? 'Distance to waypoint' : sweep ? 'Sweep lanes completed' : 'Distance to goal');
  const target = mission?.returning ? HarborChart.dockApproach : focus ? mission.goal : state.goal;
  const distance = phase === 'finished' ? 0 : target && boat ? Navigation.distance(boat, target) : null;
  if (sweep && !mission?.returning && !focus) set('progress-value', `${mission?.coveredLanes.size ?? 0} / ${lanes.length}`);
  else ui['progress-value'].innerHTML = distance === null ? '—' : `${distance.toFixed(1)} <span>m</span>`;
  set('dock-distance', mission?.returning ? `${distance.toFixed(1)} m` : '—');
  set('position', boat ? `${boat.x.toFixed(1)}, ${boat.y.toFixed(1)}` : '—');
  set('tracks', mission?.tracker.tracks.filter(track => track.moving && mission.time - track.last < 0.41).length ?? 0);
  const risk = mission?.nearestRisk;
  set('cpa', risk ? `${risk.dcpa.toFixed(1)} m / ${risk.tcpa.toFixed(1)} s` : '—');
  if (focus) updateFocus(mission, focusSweep);
  set('route-key', focus && focusDetour ? 'A* detour' : mission || sweep ? 'Planned route' : 'Pre-scan route');
  appendEvents(mission);
  renderReport();
}

function sweepLine(mission) {
  if (!mission?.zone || mission.returning || !mission.goal?.end) return [];
  return mission.lanes[mission.goal.lane];
}

function updateFocus(mission, sweep) {
  const {boat, goal, phase, route, grid, navigationCells} = mission;
  const [start, end] = sweepLine(mission);
  const nearest = mission.scan?.reduce((range, ray) => ray.hit ? Math.min(range, ray.range) : range, Infinity) ?? Infinity;
  const obstructed = (a, b) => Navigation.lineClear(grid, grid.chart, a, b)
    && !Navigation.lineClear(grid, navigationCells, a, b);
  focusDetour = !!(active() && !mission.manual && navigationCells && goal && route.length > 2
    && (obstructed(boat, goal) || (start && obstructed(start, end))));
  const crossing = ['CPA_YIELD', 'HOLD'].includes(mission.mode);
  const alerts = {
    REJOIN: ['Rejoining route', 'Clearing the planner’s safety margin at reduced speed.', 'caution'],
    NO_PATH: ['Waiting for a safe route', 'The planner will retry as the scan updates.', 'caution'],
    BRAKE: ['Braking', 'A close return was detected ahead.', 'caution'],
    MANUAL: ['Manual control', 'Virtual LiDAR monitors the area while the helm is in use.', 'live']
  };
  const [title, detail, tone] = phase === 'failed' ? [mission.events[0].title, mission.events[0].detail, 'error']
    : phase === 'finished' ? [mission.returning ? 'Service dock reached' : mission.result?.outcome ?? 'Navigation complete', mission.events[0]?.detail, 'good']
    : crossing ? ['Yielding to crossing traffic', 'CPA/TCPA predicts a close approach.', 'caution']
    : alerts[mission.mode] ?? (focusDetour
      ? ['Detour active', 'The planner is routing R1 around occupied cells.', 'caution']
      : Number.isFinite(nearest) ? ['Obstacle detected', 'Virtual LiDAR is tracking returns near the vessel.', 'caution']
        : ['Scanning for obstacles', 'Virtual LiDAR is monitoring the vessel’s route.', 'live']);
  const area = sweep ? `Zone ${mission.zone}` : mission.returning ? 'Dock Approach' : 'Transit';
  const lane = sweep && goal ? `Lane ${goal.lane + 1}` : '';
  set('page-title', `${area} · Live Operations`);
  set('page-description', sweep ? `R1 area sweep${lane ? ` · ${lane} of ${mission.lanes.length}` : ''}`
    : mission.returning ? 'R1 return to service dock' : 'R1 point-to-point navigation');
  set('map-title', sweep ? `${area} Operations Map` : 'Local Operations Map');
  setPill('avoidance-status', phase === 'paused' ? ['Paused', 'caution']
    : [tone === 'caution' ? 'Active' : tone === 'live' ? 'Monitoring' : tone === 'good' ? 'Complete' : 'Stopped', tone]);
  ui['avoidance-note'].dataset.tone = tone;
  const symbol = tone === 'caution' || tone === 'error' ? 'warning' : tone === 'good' ? 'check' : 'radar';
  if (ui['avoidance-symbol'].dataset.icon !== symbol) {
    ui['avoidance-symbol'].dataset.icon = symbol;
    ui['avoidance-symbol'].innerHTML = icon(symbol);
  }
  set('avoidance-title', title);
  set('avoidance-detail', detail || '');
  set('focus-scan', Number.isFinite(nearest) ? `${nearest.toFixed(1)} sim m` : 'No returns');
  set('focus-planner', crossing ? 'CPA/TCPA' : focusDetour ? 'A* detour' : 'A*');
  set('focus-target', !goal ? '—' : sweep ? `${lane} waypoint` : mission.returning ? 'Service dock' : 'Destination');
  ui['focus-coverage'].hidden = !sweep;
  if (sweep) {
    ui['focus-lanes'].max = mission.lanes.length;
    ui['focus-lanes'].value = mission.coveredLanes.size;
    set('focus-lane-count', `${mission.coveredLanes.size} / ${mission.lanes.length}`);
  }
}

function paint() {
  const mission = state.mission, sweep = state.mode === 'sweep';
  const start = sweep ? lanes[0]?.[0] : state.start;
  if (!['overview', 'plan', 'manual', 'recovery', 'focus'].includes(currentPage)) return;
  const focus = currentPage === 'focus' && !!mission;
  const returnView = mission?.returning || currentPage === 'recovery';
  draw({zone: sweep && !returnView ? state.zone : null, lanes: returnView ? [] : lanes,
    preview: mission || returnView ? [] : draftRoute,
    track: mission?.track ?? [],
    route: mission?.route.length ? [mission.boat, ...mission.route.slice(1)] : [],
    objects: mission?.objects() ?? (start ? initialObstacles(start, state.goal ? [state.goal] : [], sweep ? state.zone : null) : []),
    scan: (focus ? state.focusLidar : state.lidar) ? mission?.scan : null, boat: mission?.boat,
    focus: focus ? {grid: mission.grid, cells: mission.navigationCells, detour: focusDetour, original: sweepLine(mission),
      label: returnView ? 'Service dock' : mission.zone ? `Lane ${(mission.goal ?? mission.goals.at(-1)).lane + 1} waypoint` : 'Destination'} : null,
    start, goal: focus ? mission.goal ?? mission.goals.at(-1) : returnView ? HarborChart.dockApproach
      : sweep ? mission?.goal ?? lanes.at(-1)?.[1] : state.goal, cursor: state.cursor});
}

function refresh() { controls(); telemetry(); renderChecks(); paint(); }

let previousTime = 0, accumulator = 0, playing = false;
function animate(now) {
  if (state.mission?.phase !== 'running') { playing = false; return; }
  const delta = previousTime ? Math.min((now - previousTime) / 1000, 0.12) : 0;
  accumulator += delta * (state.mission.manual ? 1 : Number(ui.rate.value));
  previousTime = now;
  while (accumulator >= DT && state.mission.phase === 'running') {
    state.mission.step();
    accumulator -= DT;
  }
  if (now - lastRender > 120 || state.mission.phase !== 'running') {
    telemetry(); lastRender = now;
  }
  paint();
  if (state.mission.phase === 'running') requestAnimationFrame(animate);
  else {
    playing = false;
    state.pick = null;
    refresh();
  }
}

function play() {
  if (playing) return;
  playing = true;
  previousTime = 0;
  requestAnimationFrame(animate);
}

function togglePlayback() {
  const mission = state.mission;
  if (mission?.phase === 'running') mission.setPaused(true);
  else if (mission?.phase === 'paused') { mission.setPaused(false); play(); }
  else { go('checks'); return; }
  refresh();
}
ui['start-run'].addEventListener('click', togglePlayback);
ui['focus-run'].addEventListener('click', togglePlayback);

let confirmAction = null;
function confirm(title, description, callback, danger = false) {
  set('confirmation-title', title);
  set('confirmation-detail', description);
  ui['confirmation-action'].className = `btn ${danger ? 'danger' : 'primary'}`;
  confirmAction = callback;
  ui.confirmation.showModal();
}
ui.confirmation.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  ui.confirmation.close();
  if (event.submitter?.value === 'confirm') confirmAction?.();
  confirmAction = null;
});

ui.approval.addEventListener('change', () => {state.approved = ui.approval.checked; refresh();});
ui.recheck.addEventListener('click', () => {updateDraft(); refresh();});
ui.launch.addEventListener('click', () => {
  if (!ready() || !state.approved || active()) return;
  confirm('Confirm Launch', 'R1 will start the selected simulation mission.', () => {
    remember();
    state.pick = null;
    state.cursor = null;
    state.reportId = null;
    state.approved = false;
    feedback();
    accumulator = 0;
    for (const checkbox of serviceChecks) checkbox.checked = false;
    state.mission = makeMission(state.mode, {...state, traffic: ui.traffic.checked, seed: 2026 + state.runCount++});
    state.mission.recordId = state.nextId++;
    go('overview');
    play();
  });
});

ui.takeover.addEventListener('click', () => {
  const mission = state.mission;
  if (!mission?.setManual(!mission.manual)) return;
  accumulator = 0;
  if (mission.manual) play();
  refresh();
});
ui.throttle.addEventListener('input', () => {
  if (state.mission?.manual) state.mission.throttle = Number(ui.throttle.value);
  set('throttle-value', `${ui.throttle.value}%`);
});
ui.sorbent.addEventListener('click', () => {state.mission?.setSorbent(!state.mission.sorbent); refresh();});

function drive(direction) {
  const mission = state.mission;
  if (!mission?.manual || mission.phase !== 'running') return;
  mission.drive = direction === 'stop' ? null : direction;
  for (const button of driveButtons) button.setAttribute('aria-pressed', String(mission.drive === button.dataset.drive));
}
for (const button of driveButtons) {
  button.addEventListener('pointerdown', event => {
    if (button.disabled) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    drive(button.dataset.drive);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => drive(null));
}
const driveKeys = {arrowup: 'forward', w: 'forward', arrowdown: 'reverse', s: 'reverse',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', ' ': 'stop'};
window.addEventListener('keydown', event => {
  if (currentPage !== 'manual' || !state.mission?.manual || ui.confirmation.open
      || event.target.matches?.('input, select, textarea') || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === ' ' && event.target.matches?.('button, a')) return;
  const direction = driveKeys[event.key.toLowerCase()];
  if (!direction) return;
  event.preventDefault();
  drive(direction);
});
window.addEventListener('keyup', event => {
  if (driveKeys[event.key.toLowerCase()] === state.mission?.drive) drive(null);
});
window.addEventListener('blur', () => drive(null));

for (const button of returnButtons) button.addEventListener('click', () => {
  if (!canReturn()) return;
  drive(null);
  confirm('Confirm Return', 'R1 will stop adsorption and navigate to the service dock.', () => {
    if (!state.mission?.requestReturn()) return;
    state.pick = null;
    state.cursor = null;
    go('recovery');
    play();
  });
});
ui.stop.addEventListener('click', () => {
  drive(null);
  confirm('Emergency Stop', 'Stop simulated propulsion and adsorption immediately.', () => {
    state.mission?.emergencyStop();
    state.pick = null;
    refresh();
  }, true);
});
ui.dock.addEventListener('click', () => {
  const mission = state.mission;
  if (!mission?.returning || mission.phase !== 'finished' || mission.docked) return;
  mission.docked = true;
  mission.event('Docking confirmed', 'The maintenance checklist is now available.', 'good');
  refresh();
});
for (const checkbox of serviceChecks) checkbox.addEventListener('change', controls);
ui.service.addEventListener('click', () => {
  if (!state.mission?.docked || !serviceChecks.every(checkbox => checkbox.checked)) return;
  state.mission.serviced = true;
  state.mission.event('Maintenance complete', 'The sorbent module, propulsion, and charging have been checked.', 'good');
  refresh();
});
ui['report-history'].addEventListener('click', event => {
  const button = event.target.closest('[data-report-id]');
  if (!button) return;
  state.reportId = Number(button.dataset.reportId);
  renderReport();
});
ui.export.addEventListener('click', () => {
  const report = selectedReport();
  if (!report) return;
  const rows = [['Mission', 'Mode', 'Outcome', 'Duration (s)', 'Distance (sim m)', 'Route calculations', 'Yield time (s)'],
    [`R1-${report.id}`, report.zone ? `Zone ${report.zone} sweep` : 'Transit', report.outcome, report.time.toFixed(1),
      report.distance.toFixed(2), report.replans, report.yieldTime.toFixed(1)], [], ['Event time (s)', 'Event', 'Detail'],
    ...report.events.slice().reverse().map(event => [event.time.toFixed(1), event.title, event.detail])];
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], {type: 'text/csv;charset=utf-8'}));
  const download = document.createElement('a');
  download.href = url;
  download.download = `clear-harbor-R1-${report.id}.csv`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

for (const button of modeButtons) button.addEventListener('click', () => {
  if (state.mode === button.dataset.mode || !editable()) return;
  remember();
  state.mode = button.dataset.mode;
  state.mission = null;
  state.pick = null;
  state.cursor = null;
  feedback();
  updateDraft();
  refresh();
});
ui['pick-start'].addEventListener('click', () => pick('start'));
ui['pick-goal'].addEventListener('click', () => pick('goal'));
ui.inject.addEventListener('click', () => pick('obstacle'));
ui['focus-inject'].addEventListener('click', () => pick('obstacle'));
ui.zone.addEventListener('change', () => chooseZone(ui.zone.value));
ui.lidar.addEventListener('click', () => {
  const key = currentPage === 'focus' ? 'focusLidar' : 'lidar';
  state[key] = !state[key];
  refresh();
});
ui['focus-view'].addEventListener('click', () => {
  if (!state.mission) return;
  if (currentPage === 'focus') go(focusOrigin);
  else {
    focusOrigin = currentPage;
    go('focus');
  }
  ui['focus-view'].focus();
});
ui.reset.addEventListener('click', () => {
  if (active() && !state.mission.result) state.mission.result = state.mission.workResult('Reset by operator');
  remember();
  Object.assign(state, {start: {...sample.start}, goal: {...sample.goal}, zone: 'A',
    mission: null, pick: null, cursor: null, runCount: 0});
  feedback();
  updateDraft();
  refresh();
});

canvas.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    state.pick = null; state.cursor = null; feedback(); refresh();
    return;
  }
  if (!editable() && state.pick !== 'obstacle') return;
  const delta = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]}[event.key];
  const home = state.pick === 'obstacle' ? state.mission.forwardPoint(10) : state.mode === 'sweep'
    ? lanes[0]?.[0] : (state.pick === 'goal' ? state.goal ?? state.start : state.start);
  if (delta) {
    event.preventDefault();
    const {x, y} = state.cursor ?? home ?? sample.start;
    const step = event.shiftKey ? 5 : 1;
    state.cursor = {x: Navigation.clamp(x + delta[0] * step, 0, HarborChart.width),
      y: Navigation.clamp(y + delta[1] * step, 0, HarborChart.height)};
    paint();
  } else if (event.key === 'Enter') {
    event.preventDefault(); choose(state.cursor ?? home ?? sample.start);
  }
});
canvas.addEventListener('blur', () => {state.cursor = null; paint();});

updateDraft();
window.addEventListener('hashchange', switchPage);
switchPage();
