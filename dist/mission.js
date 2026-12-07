const HarborMission = (() => {
  const nav = typeof module === 'undefined' ? Navigation : require('./navigation.js');
  const chart = typeof module === 'undefined' ? HarborChart : require('./chart.js');
  const {DT, HULL_RADIUS, distance} = nav;
  const ARRIVAL_DISTANCE = 1.15;
  const DOCK_CLEARANCE = 4;
  const sample = {start: {x: 24, y: 35}, goal: {x: 64, y: 24}};
  const fixtures = [{x: 34.5, y: 32.1, r: 2.75}, {x: 54.8, y: 26.7, r: 2.6}, {x: 52.2, y: 38, r: 2.1}];

  function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function initialObstacles(start, goals, zone) {
    return zone ? [] : fixtures.filter(object => [start, ...goals].every(point => distance(object, point) > object.r + 3.5));
  }

  function preview(start, goal, zone = null) {
    const grid = new nav.OccupancyGrid(chart.width, chart.height, (point, margin) => chart.allowed(point, margin, zone));
    return nav.smoothPath(grid, grid.chart, nav.astar(grid, grid.chart, start, goal));
  }

  class Mission {
    constructor({start, goals, lanes = [], zone = null, traffic = true, seed = Math.floor(Math.random() * 2 ** 32), scene = null}) {
      this.zone = zone;
      this.start = {...start};
      this.goals = goals.map(point => ({...point}));
      this.lanes = lanes;
      this.traffic = traffic;
      this.random = seededRandom(seed);
      this.grid = new nav.OccupancyGrid(scene?.width ?? chart.width, scene?.height ?? chart.height,
        scene?.allowed ?? ((point, margin) => chart.allowed(point, margin, zone)));
      this.extraClearance = zone || scene ? 0 : 0.6;
      this.allowed = scene?.allowed ?? ((point, margin) => chart.allowed(point, margin, zone));
      this.static = [...(scene?.obstacles ?? initialObstacles(start, goals, zone))];
      this.moving = [...(scene?.moving ?? [])];
      this.boat = {...start, speed: 0, heading: Math.atan2(goals[0].y - start.y, goals[0].x - start.x)};
      this.track = [{...this.boat}];
      this.tracker = new nav.Tracker();
      this.route = [];
      this.rejoin = null;
      this.events = [];
      this.index = 0;
      this.tick = 0;
      this.holdUntil = -1;
      this.replanAt = -1;
      const routeLength = this.goals.reduce((total, point, index) =>
        total + distance(index ? this.goals[index - 1] : this.start, point), 0);
      this.nextHazardAt = (8 + this.random() * 3) * Math.min(1, routeLength / 21);
      this.spawned = 0;
      this.replans = 0;
      this.yieldSteps = 0;
      this.travelled = 0;
      this.skipped = 0;
      this.blockedSince = null;
      this.lastProgress = 0;
      this.minClearance = Infinity;
      this.nearestRisk = null;
      this.coveredLanes = new Set();
      this.incompleteLanes = new Set();
      this.phase = 'running';
      this.mode = 'GO';
      this.manual = false;
      this.drive = null;
      this.throttle = 55;
      this.sorbent = !!zone;
      this.returning = false;
      this.docked = false;
      this.serviced = false;
      this.result = null;
      this.maxTime = scene?.maxTime ?? Math.max(205, routeLength * 6 + 60);
      this.event(zone ? 'Area sweep started' : 'Transit started', zone ? `Sweeping Zone ${zone}` : 'Navigating to the selected destination');
    }

    get time() { return this.tick * DT; }
    get goal() { return this.goals[this.index]; }
    get atDock() {
      return this.returning && this.phase === 'finished' && distance(this.boat, chart.dockApproach) <= ARRIVAL_DISTANCE;
    }

    event(title, detail = '', tone = 'info') {
      this.events.unshift({time: this.time, title, detail, tone});
      if (this.events.length > 60) this.events.pop();
    }

    objects(time = this.time) {
      return [...this.static, ...this.moving.filter(item => time >= item.at && time <= item.until)
        .map(item => ({...item, x: item.x + item.vx * (time - item.at), y: item.y + item.vy * (time - item.at), moving: true}))];
    }

    setPaused(paused) {
      if (this.phase !== (paused ? 'running' : 'paused')) return;
      this.phase = paused ? 'paused' : 'running';
      this.event(paused ? 'Mission paused' : 'Mission resumed');
    }

    setManual(enabled) {
      if (this.returning || !['running', 'paused'].includes(this.phase) || this.manual === enabled) return false;
      this.manual = enabled;
      this.drive = null;
      this.boat.speed = 0;
      if (enabled) this.manualStartedAt = this.time;
      else this.maxTime += this.time - this.manualStartedAt;
      this.phase = enabled ? 'running' : 'paused';
      this.route = [];
      this.rejoin = null;
      this.replanAt = -1;
      this.blockedSince = null;
      this.event(enabled ? 'Manual control enabled' : 'Manual control released', enabled ? '' : 'Resume the mission from Overview.');
      return true;
    }

    setSorbent(enabled) {
      if (!this.manual) return;
      this.sorbent = enabled;
      this.event(enabled ? 'Sorbent module enabled' : 'Sorbent module disabled');
    }

    workResult(outcome) {
      return {outcome, zone: this.zone, time: this.time, distance: this.travelled, replans: this.replans,
        yieldTime: this.yieldSteps * DT, lanes: this.lanes.map((_, i) => this.coveredLanes.has(i) ? 'Complete'
          : this.incompleteLanes.has(i) ? 'Skipped' : 'Pending'), events: this.events.map(event => ({...event}))};
    }

    requestReturn() {
      if (this.returning || this.phase === 'failed') return false;
      this.result ??= this.workResult('Returned early');
      this.returning = true;
      this.phase = 'running';
      this.mode = 'GO';
      this.manual = false;
      this.drive = null;
      this.sorbent = false;
      this.traffic = false;
      this.goals = [chart.dockApproach];
      this.index = 0;
      this.route = [];
      this.rejoin = null;
      this.allowed = chart.allowed;
      this.grid.setChart(this.allowed);
      this.navigationCells = null;
      this.replanAt = -1;
      this.blockedSince = null;
      this.maxTime = this.time + Math.max(190, distance(this.boat, this.goal) * 6);
      this.event('Return initiated', 'Navigating to the service dock.');
      return true;
    }

    emergencyStop() {
      if (!['running', 'paused'].includes(this.phase)) return;
      this.manual = false;
      this.drive = null;
      this.sorbent = false;
      this.fail('EMERGENCY_STOP', 'Emergency stop activated', 'Propulsion and adsorption stopped.');
    }

    manualControl(risks) {
      const stopped = {speed: 0, turn: 0, mode: 'MANUAL', hold: this.holdUntil};
      if (risks.some(risk => risk.dangerous)) return {...stopped, mode: 'CPA_YIELD'};
      if (this.drive === 'left' || this.drive === 'right') return {...stopped, turn: this.drive === 'left' ? -0.65 : 0.65};
      if (!this.drive || this.throttle === 0) return stopped;
      const direction = this.drive === 'reverse' ? -1 : 1;
      const x = Math.cos(this.boat.heading) * direction, y = Math.sin(this.boat.heading) * direction;
      const look = {x: this.boat.x + x * 1.6, y: this.boat.y + y * 1.6};
      const clear = nav.lineClear(this.grid, this.grid.inflated(-0.75), this.boat, look);
      const near = this.scan.some(ray => ray.hit && ray.range < 1.35 + Math.abs(this.boat.speed)
        && ray.dx * x + ray.dy * y > 0.88);
      return clear && !near ? {...stopped, speed: direction * (0.35 + this.throttle * 0.008)} : {...stopped, mode: 'BRAKE'};
    }

    canPlaceObstacle(point, radius) {
      return this.allowed(point, radius + 0.2) && distance(point, this.boat) >= 6
        && distance(point, chart.dockApproach) >= radius + DOCK_CLEARANCE
        && this.goals.slice(this.index).every(goal => distance(goal, point) >= radius + 3)
        && this.objects().every(other => distance(other, point) >= other.r + radius + 0.8);
    }

    addObstacle(point, radius = 1.35) {
      const safe = this.phase === 'running' || this.phase === 'paused';
      if (!safe || !this.canPlaceObstacle(point, radius)) return false;
      this.static.push({...point, r: radius});
      this.event('Floating obstacle appeared', 'The planner will detect it through virtual LiDAR.', 'warn');
      return true;
    }

    forwardPoint(length) {
      const points = [this.boat, ...this.route.slice(1)];
      if (points.length === 1 && this.goal) points.push(this.goal);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], segment = distance(a, b);
        if (segment < 1e-6) continue;
        const dx = (b.x - a.x) / segment, dy = (b.y - a.y) / segment;
        if (length <= segment) return {x: a.x + dx * length, y: a.y + dy * length, dx, dy};
        length -= segment;
      }
      return null;
    }

    spawnTraffic() {
      const radius = 1.45 + this.random() * 0.23;
      const forward = this.forwardPoint(13 + this.random() * 2);
      if (!forward) return false;
      const velocity = 0.43 + this.random() * 0.07, lead = 7.6, tail = 5.2;
      const firstSide = this.random() < 0.5 ? -1 : 1;
      for (const side of [firstSide, -firstSide]) {
        const dx = -forward.dy * side, dy = forward.dx * side;
        const from = {x: forward.x - dx * lead, y: forward.y - dy * lead};
        const to = {x: forward.x + dx * tail, y: forward.y + dy * tail};
        const clear = Array.from({length: 9}, (_, index) => index / 8).every(ratio => {
          const point = {x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio};
          return this.allowed(point, radius + 0.3) && this.static.every(ob => distance(point, ob) > radius + ob.r + 0.6);
        });
        if (!clear) continue;
        this.moving.push({...from, r: radius, vx: dx * velocity, vy: dy * velocity,
          at: this.time, until: this.time + (lead + tail) / velocity});
        this.event('Crossing traffic entered', 'The tracker estimates motion from consecutive scans.', 'warn');
        return true;
      }
      return false;
    }

    spawnFloating(point, radius = this.zone ? 1.1 : 1.45) {
      if (!point || !this.canPlaceObstacle(point, radius)) return false;
      // The scenario generator only introduces obstacles if there is room to detour.
      // The navigator still discovers each obstacle from its own scan.
      const blocked = this.grid.chart.slice();
      const objects = [...this.static, {...point, r: radius}];
      for (let id = 0; id < blocked.length; id++) {
        const cell = this.grid.point(id);
        if (objects.some(object => distance(cell, object) < object.r + 2.65)) blocked[id] = 1;
      }
      const remaining = this.goals.slice(this.index);
      if (remaining.some((goal, index) => !nav.astar(this.grid, blocked, index ? remaining[index - 1] : this.boat, goal).length)) return false;
      return this.addObstacle(point, radius);
    }

    spawnNearbyFloating() {
      // Narrow sweeps can leave too little space on the current leg.
      // Look nearby while preserving clearance and a route to each remaining waypoint.
      const startAngle = this.random() * 2 * Math.PI;
      for (let i = 0; i < 16; i++) {
        const angle = startAngle + i * Math.PI / 8;
        const range = 6.5 + this.random() * 5;
        const point = {x: this.boat.x + Math.cos(angle) * range, y: this.boat.y + Math.sin(angle) * range};
        if (this.spawnFloating(point, this.zone ? 0.85 : 1.1)) return true;
      }
      return false;
    }

    maybeSpawn() {
      if (!this.traffic || this.spawned || this.time < this.nextHazardAt) return;
      const point = this.forwardPoint(9 + this.random() * 4);
      const appeared = (!this.zone && this.spawnTraffic()) || this.spawnFloating(point) || this.spawnNearbyFloating();
      if (appeared) this.spawned++;
      this.nextHazardAt = this.time + 3.5;
    }

    replan(blocked) {
      const path = nav.astar(this.grid, blocked, this.boat, this.goal);
      this.route = nav.smoothPath(this.grid, blocked, path);
      if (!this.route.length) this.findRejoin(blocked);
      this.replanAt = this.time + 1;
      this.replans++;
    }

    findRejoin(blocked) {
      const {grid, boat} = this;
      const cell = grid.cell(boat);
      if (grid.open(blocked, cell.x, cell.y)) return;
      // The hull may be in a free cell with a conservative inflated margin around it.
      // Apply the smaller clearance only along a short exit into the full-clearance route.
      const local = grid.inflated(-0.75);
      if (!grid.open(local, cell.x, cell.y)) return;
      const exits = [];
      for (let y = cell.y - 3; y <= cell.y + 3; y++) {
        for (let x = cell.x - 3; x <= cell.x + 3; x++) {
          const point = {x, y};
          if (grid.open(blocked, x, y) && distance(boat, point) <= 3.2 && nav.lineClear(grid, local, boat, point)) {
            exits.push(point);
          }
        }
      }
      exits.sort((a, b) => distance(boat, a) - distance(boat, b) + (distance(a, this.goal) - distance(b, this.goal)) * 0.25);
      for (const exit of exits) {
        const path = nav.astar(grid, blocked, exit, this.goal);
        if (!path.length) continue;
        this.rejoin = exit;
        this.route = [{x: boat.x, y: boat.y}, ...nav.smoothPath(grid, blocked, path)];
        this.event('Rejoining the route', 'The vessel is clearing the planner’s safety margin at reduced speed.', 'warn');
        return;
      }
    }

    rejoinControl(risks) {
      const normal = nav.control(this.boat, this.rejoin, risks, this.scan, this.holdUntil, this.time);
      if (risks.some(risk => risk.dangerous)) return normal;
      const error = nav.wrap(Math.atan2(this.rejoin.y - this.boat.y, this.rejoin.x - this.boat.x) - this.boat.heading);
      if (Math.abs(error) > 0.4) {
        return {speed: 0, turn: nav.clamp(1.6 * error, -0.7, 0.7), mode: 'REJOIN', hold: this.holdUntil};
      }
      if (normal.mode !== 'GO') return normal;
      return {...normal, speed: Math.min(normal.speed, 0.33), mode: 'REJOIN'};
    }

    target() {
      if (!this.route.length) return null;
      return this.route.slice(1).find(point => distance(point, this.boat) > 0.55) ?? this.goal;
    }

    advanceGoal(skipped = false) {
      const goal = this.goal;
      if (skipped) {
        this.skipped++;
        this.incompleteLanes.add(goal.lane);
        this.event('Sweep waypoint skipped', 'A safe approach was not available.', 'warn');
      }
      if (goal.end && !this.incompleteLanes.has(goal.lane)) {
        this.coveredLanes.add(goal.lane);
        this.event(`Sweep lane ${goal.lane + 1} complete`);
      }
      this.index++;
      this.replanAt = -1;
      this.route = [];
      this.rejoin = null;
      this.blockedSince = null;
      this.lastProgress = this.time;
      this.boat.speed *= 0.4;
      if (this.goal) return;
      this.phase = 'finished';
      this.mode = 'ARRIVED';
      this.recordFinalPoint();
      if (this.returning) {
        this.event('Service dock reached', 'Confirm docking to open the maintenance checklist.', 'good');
        return;
      }
      this.event(this.zone ? (this.skipped ? 'Sweep finished with gaps' : 'Area sweep complete') : 'Destination reached',
        this.zone ? `${this.coveredLanes.size} of ${this.lanes.length} lanes completed` : 'The vessel has stopped at its destination.', 'good');
      this.result = this.workResult(this.zone ? (this.skipped ? 'Sweep finished with gaps' : 'Area sweep complete') : 'Destination reached');
    }

    recordFinalPoint() {
      this.boat.speed = 0;
      this.track.push({...this.boat});
    }

    fail(mode, title, detail) {
      this.phase = 'failed';
      this.mode = mode;
      this.recordFinalPoint();
      this.event(title, detail, 'warn');
      this.result ??= this.workResult(title);
    }

    step() {
      if (this.phase !== 'running') return;
      if (!this.manual) this.maybeSpawn();
      this.scan = nav.scanLidar(this.boat, this.objects());
      const tracks = this.tracker.update(nav.lidarClusters(this.scan, this.grid.nx - 1, this.grid.ny - 1), this.time);
      const moving = tracks.filter(track => track.moving && this.time - track.last < 0.41);
      const risks = moving.map(track => nav.cpaTcpa(this.boat, track));
      this.nearestRisk = risks.reduce((best, risk) => !best || risk.dcpa < best.dcpa ? risk : best, null);
      this.grid.update(this.boat, this.scan, new Set(moving.flatMap(track => track.ids)));
      const blocked = this.grid.inflated(this.extraClearance);
      this.navigationCells = blocked;
      if (this.rejoin && (distance(this.boat, this.rejoin) < 0.45
          || !nav.lineClear(this.grid, this.grid.inflated(-0.75), this.boat, this.rejoin))) {
        this.rejoin = null;
        this.replanAt = -1;
      }
      let target = this.target();
      const invalidated = !this.rejoin && target && !nav.lineClear(this.grid, blocked, this.boat, target);
      if (invalidated && !this.events.some(event => event.title === 'Route adjusted' && this.time - event.time < 2)) {
        this.event('Route adjusted', 'LiDAR returns changed the available route.');
      }
      if (!this.manual && !this.rejoin && (invalidated || this.time + 1e-8 >= this.replanAt)) {
        this.replan(blocked);
        target = this.target();
      }
      const command = this.manual ? this.manualControl(risks) : this.rejoin ? this.rejoinControl(risks)
        : nav.control(this.boat, target, risks, this.scan, this.holdUntil, this.time);
      this.holdUntil = command.hold;
      if (command.mode === 'CPA_YIELD') this.yieldSteps++;
      if (command.mode !== this.mode) {
        if (command.mode === 'CPA_YIELD' && this.mode !== 'HOLD') {
          this.event('Yielding to crossing traffic', `Predicted closest approach ${this.nearestRisk.dcpa.toFixed(1)} m`, 'warn');
        } else if (command.mode === 'BRAKE') this.event('Braking', 'A close return was detected ahead.', 'warn');
        else if (command.mode === 'NO_PATH') this.event('Waiting for a safe route', 'The planner will retry as the scan updates.', 'warn');
        else if (command.mode === 'GO') this.event('Navigation resumed');
      }
      this.mode = command.mode;
      const previous = {...this.boat};
      nav.integrate(this.boat, command);
      this.tick++;
      const moved = distance(previous, this.boat);
      this.travelled += moved;
      if (Math.abs(this.boat.speed) > 0.08 && distance(this.track.at(-1), this.boat) >= 0.3) this.track.push({...this.boat});
      const clearance = this.objects().reduce((minimum, object) =>
        Math.min(minimum, distance(this.boat, object) - object.r - HULL_RADIUS), Infinity);
      this.minClearance = Math.min(this.minClearance, clearance);
      if (clearance <= 0 || !this.allowed(this.boat, HULL_RADIUS)) {
        this.fail('COLLISION', 'Mission stopped', clearance <= 0 ? 'Contact with an obstacle.' : 'The vessel reached the operating boundary.');
        return;
      }
      if (this.manual) return;
      if (distance(this.boat, this.goal) <= ARRIVAL_DISTANCE) { this.advanceGoal(); return; }
      if (command.mode === 'NO_PATH' || command.mode === 'BRAKE') this.blockedSince ??= this.time;
      else this.blockedSince = null;
      if (this.blockedSince !== null && this.time - this.blockedSince > 19) {
        if (this.returning) this.fail('NO_PATH', 'Return blocked', 'No safe route to the service dock.');
        else if (this.zone) this.advanceGoal(true);
        else this.fail('NO_PATH', 'No safe route found', 'Reset or choose a different destination.');
      } else if (this.time >= this.maxTime) this.fail('TIMEOUT', 'Mission time limit reached', 'Reset or try a shorter route.');
    }
  }

  function makeMission(mode, {start, goal, zone, traffic, seed}) {
    if (mode === 'transit') return new Mission({start, goals: [goal], traffic, seed});
    const lanes = chart.coverage(zone);
    const goals = lanes.flatMap(([a, b], lane) => [{...a, lane, end: false}, {...b, lane, end: true}]);
    return new Mission({start: goals.shift(), goals, lanes, zone, traffic, seed});
  }

  return {Mission, makeMission, preview, sample, initialObstacles, DT};
})();

if (typeof module !== 'undefined') module.exports = HarborMission;
