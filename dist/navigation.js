/* Browser port of the supplied Harbor MVP v0.4/v0.5 perception and navigation loop. */
const Navigation = (() => {
  const DT = 0.2;
  const HULL_RADIUS = 0.65;
  const SENSOR_RANGE = 18;
  const MARGIN = 1.25;
  const RAYS = Array.from({length: 120}, (_, i) => (i - 60) * Math.PI / 60);
  const MOVES = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => [dx, dy]))
    .filter(([dx, dy]) => dx || dy);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

  function rayCircleDistance(boat, dx, dy, circle) {
    const px = boat.x - circle.x, py = boat.y - circle.y;
    const b = px * dx + py * dy;
    const discriminant = b * b - px * px - py * py + circle.r * circle.r;
    if (discriminant < 0) return Infinity;
    const root = Math.sqrt(discriminant);
    if (-b - root >= 0) return -b - root;
    return -b + root >= 0 ? -b + root : Infinity;
  }

  function scanLidar(boat, circles) {
    return RAYS.map(offset => {
      const theta = boat.heading + offset;
      const dx = Math.cos(theta), dy = Math.sin(theta);
      let range = SENSOR_RANGE;
      for (const circle of circles) range = Math.min(range, rayCircleDistance(boat, dx, dy, circle));
      return {range, dx, dy, hit: range < SENSOR_RANGE, x: boat.x + range * dx, y: boat.y + range * dy};
    });
  }

  function fitCircle(points) {
    if (points.length < 3) return null;
    const n = points.length;
    const mx = points.reduce((sum, p) => sum + p.x, 0) / n;
    const my = points.reduce((sum, p) => sum + p.y, 0) / n;
    let xx = 0, yy = 0, xy = 0, xq = 0, yq = 0;
    for (const point of points) {
      const x = point.x - mx, y = point.y - my, q = x * x + y * y;
      xx += x * x; yy += y * y; xy += x * y; xq += x * q; yq += y * q;
    }
    const determinant = xx * yy - xy * xy;
    if (determinant < 1e-9) return null;
    const u = (xq * yy - yq * xy) / (2 * determinant);
    const v = (yq * xx - xq * xy) / (2 * determinant);
    const r = Math.sqrt((xx + yy) / n + u * u + v * v);
    return r >= 0.35 && r <= 7 ? {x: mx + u, y: my + v, r} : null;
  }

  function lidarClusters(scan, width, height) {
    const groups = [];
    let current = [];
    for (const [index, ray] of scan.entries()) {
      if (current.length && (!ray.hit || distance(ray, scan[current.at(-1)]) > 0.85)) {
        groups.push(current);
        current = [];
      }
      if (ray.hit) current.push(index);
    }
    if (current.length) groups.push(current);
    if (groups.length > 1 && groups[0][0] === 0 && groups.at(-1).at(-1) === scan.length - 1
        && distance(scan[0], scan.at(-1)) < 0.85) groups[0] = [...groups.pop(), ...groups[0]];
    return groups.flatMap(ids => {
      const circle = fitCircle(ids.map(i => scan[i]));
      return circle && circle.x >= 0 && circle.x <= width && circle.y >= 0 && circle.y <= height
        ? [{...circle, ids}] : [];
    });
  }

  class Tracker {
    tracks = [];

    update(detections, time) {
      this.tracks = this.tracks.filter(track => time - track.last <= 2);
      const assigned = new Set();
      for (const detection of detections) {
        let nearest = null, best = 2.5;
        for (const track of this.tracks) {
          const gap = distance(track, detection);
          if (!assigned.has(track) && gap < best) { nearest = track; best = gap; }
        }
        if (!nearest) {
          const track = {...detection, vx: 0, vy: 0, last: time, age: 1,
            history: [{...detection, time}], evidence: 0, moving: false};
          this.tracks.push(track);
          assigned.add(track);
          continue;
        }
        const history = [...nearest.history, {...detection, time}].slice(-18);
        if (history.length >= 5) {
          const mean = history.reduce((sum, point) => sum + point.time, 0) / history.length;
          let variance = 0, x = 0, y = 0;
          for (const point of history) {
            const offset = point.time - mean;
            variance += offset * offset; x += offset * point.x; y += offset * point.y;
          }
          if (variance > 1e-8) { nearest.vx = x / variance; nearest.vy = y / variance; }
        }
        const credible = nearest.age >= 9 && history.length >= 10 && time - history[0].time >= 1.799
          && Math.hypot(nearest.vx, nearest.vy) > 0.25;
        const evidence = clamp(nearest.evidence + (credible ? 1 : -1), 0, 10);
        Object.assign(nearest, detection, {history, evidence, moving: evidence >= 5, last: time, age: nearest.age + 1});
        assigned.add(nearest);
      }
      return this.tracks;
    }
  }

  function cpaTcpa(boat, track, horizon = 17) {
    const x = track.x - boat.x, y = track.y - boat.y;
    const vx = track.vx - boat.speed * Math.cos(boat.heading);
    const vy = track.vy - boat.speed * Math.sin(boat.heading);
    const speedSquared = vx * vx + vy * vy;
    const tcpa = speedSquared > 1e-5 ? clamp(-(x * vx + y * vy) / speedSquared, 0, horizon) : 0;
    const dcpa = Math.hypot(x + vx * tcpa, y + vy * tcpa);
    return {tcpa, dcpa, dangerous: track.moving && dcpa < HULL_RADIUS + track.r + 1.6 && Math.hypot(x, y) < 18};
  }

  class OccupancyGrid {
    constructor(width, height, allowed) {
      this.nx = Math.floor(width) + 1;
      this.ny = Math.floor(height) + 1;
      const cells = this.nx * this.ny;
      this.logOdds = new Float32Array(cells);
      this.observed = new Uint8Array(cells);
      this.chart = new Uint8Array(cells);
      this.setChart(allowed);
    }

    setChart(allowed) {
      for (let id = 0; id < this.chart.length; id++) {
        const point = this.point(id);
        this.chart[id] = Number(!allowed(point, HULL_RADIUS + 0.7));
      }
    }

    id(x, y) { return y * this.nx + x; }
    cell(point) { return {x: Math.round(point.x), y: Math.round(point.y)}; }
    point(id) { return {x: id % this.nx, y: Math.floor(id / this.nx)}; }
    inside(x, y) { return x >= 0 && x < this.nx && y >= 0 && y < this.ny; }
    open(blocked, x, y) { return this.inside(x, y) && !blocked[this.id(x, y)]; }

    update(boat, scan, movingHits) {
      this.observed.fill(0);
      for (const [index, ray] of scan.entries()) {
        const end = ray.range - (ray.hit ? 0.85 : 0.5);
        for (let s = 0.5; s < end; s += 0.55) {
          const x = Math.round(boat.x + s * ray.dx), y = Math.round(boat.y + s * ray.dy);
          if (this.inside(x, y)) {
            const id = this.id(x, y);
            if (!this.observed[id]) this.observed[id] = 1;
          }
        }
        const endpoint = this.cell(ray);
        if (ray.hit && !movingHits.has(index) && this.inside(endpoint.x, endpoint.y)) {
          this.observed[this.id(endpoint.x, endpoint.y)] = 2;
        }
      }
      for (let id = 0; id < this.logOdds.length; id++) {
        const correction = this.observed[id] === 2 ? 1.4 : this.observed[id] === 1 ? -0.35 : 0;
        this.logOdds[id] = clamp(this.logOdds[id] * (1 - 0.006 * DT) + correction, -3, 4);
      }
    }

    inflated(extraClearance = 0) {
      const blocked = this.chart.slice();
      const radius = HULL_RADIUS + MARGIN + 0.35 + extraClearance;
      for (let id = 0; id < this.logOdds.length; id++) {
        if (this.logOdds[id] <= 1.05) continue;
        const {x, y} = this.point(id);
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            if (Math.hypot(ox, oy) <= radius && this.inside(x + ox, y + oy)) {
              blocked[this.id(x + ox, y + oy)] = 1;
            }
          }
        }
      }
      return blocked;
    }
  }

  class MinHeap {
    entries = [];

    push(node) {
      const list = this.entries;
      let i = list.length;
      list.push(node);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (list[parent].priority <= node.priority) break;
        list[i] = list[parent];
        i = parent;
      }
      list[i] = node;
    }

    pop() {
      const list = this.entries;
      const first = list[0], last = list.pop();
      if (!list.length) return first;
      let i = 0;
      while (2 * i + 1 < list.length) {
        let child = 2 * i + 1;
        if (child + 1 < list.length && list[child + 1].priority < list[child].priority) child++;
        if (list[child].priority >= last.priority) break;
        list[i] = list[child];
        i = child;
      }
      list[i] = last;
      return first;
    }
  }

  function astar(grid, blocked, from, to) {
    const start = grid.cell(from), goal = grid.cell(to);
    if (!grid.open(blocked, start.x, start.y) || !grid.open(blocked, goal.x, goal.y)) return [];
    const first = grid.id(start.x, start.y), last = grid.id(goal.x, goal.y);
    const parent = new Int32Array(blocked.length).fill(-1);
    const costs = new Float64Array(blocked.length).fill(Infinity);
    const seen = new Uint8Array(blocked.length);
    const queue = new MinHeap();
    costs[first] = 0;
    queue.push({id: first, priority: 0});
    while (queue.entries.length) {
      const {id} = queue.pop();
      if (seen[id]) continue;
      if (id === last) {
        const route = [];
        for (let cursor = id; cursor !== -1; cursor = parent[cursor]) route.push(grid.point(cursor));
        return route.reverse();
      }
      seen[id] = 1;
      const {x, y} = grid.point(id);
      for (const [dx, dy] of MOVES) {
        const u = x + dx, v = y + dy;
        if (!grid.open(blocked, u, v)) continue;
        if (dx && dy && (!grid.open(blocked, x + dx, y) || !grid.open(blocked, x, y + dy))) continue;
        const next = grid.id(u, v);
        const cost = costs[id] + Math.hypot(dx, dy);
        if (cost + 1e-8 >= costs[next]) continue;
        costs[next] = cost;
        parent[next] = id;
        queue.push({id: next, priority: cost + Math.hypot(u - goal.x, v - goal.y)});
      }
    }
    return [];
  }

  function lineClear(grid, blocked, a, b) {
    const samples = Math.max(2, Math.ceil(distance(a, b) * 4));
    let previous = grid.cell(a);
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      const x = Math.round(a.x + (b.x - a.x) * f), y = Math.round(a.y + (b.y - a.y) * f);
      if (!grid.open(blocked, x, y)) return false;
      if (previous.x !== x && previous.y !== y
          && (!grid.open(blocked, previous.x, y) || !grid.open(blocked, x, previous.y))) return false;
      previous = {x, y};
    }
    return true;
  }

  function smoothPath(grid, blocked, path) {
    if (path.length < 3) return path;
    const result = [path[0]];
    let index = 0;
    while (index < path.length - 1) {
      let far = path.length - 1;
      while (far > index + 1 && !lineClear(grid, blocked, path[index], path[far])) far--;
      result.push(path[far]);
      index = far;
    }
    return result;
  }

  function control(boat, target, risks, scan, holdUntil, time) {
    const stop = (mode, duration = 0) => ({speed: 0, turn: 0, mode, hold: Math.max(holdUntil, time + duration)});
    const front = scan.reduce((min, ray, i) => Math.abs(RAYS[i]) <= 24 * Math.PI / 180 + 1e-9
      ? Math.min(min, ray.range) : min, SENSOR_RANGE);
    const brakeDistance = 1.2 + boat.speed * 0.5 + boat.speed * boat.speed / 1.3;
    if (!target) return stop('NO_PATH');
    if (front < brakeDistance) return stop('BRAKE', 0.8);
    if (risks.some(risk => risk.dangerous)) return stop('CPA_YIELD', 1.2);
    if (time < holdUntil) return stop('HOLD');
    const error = wrap(Math.atan2(target.y - boat.y, target.x - boat.x) - boat.heading);
    return {speed: 0.78 * Math.max(0.22, 1 - Math.abs(error) / (Math.PI * 100 / 180)) * (front < 6 ? 0.52 : 1),
      turn: clamp(1.6 * error, -0.7, 0.7), mode: 'GO', hold: holdUntil};
  }

  function integrate(boat, command) {
    const tau = command.speed >= boat.speed ? 0.65 : 0.32;
    boat.speed += (command.speed - boat.speed) * Math.min(1, DT / tau);
    boat.heading = wrap(boat.heading + command.turn * DT);
    boat.x += boat.speed * Math.cos(boat.heading) * DT;
    boat.y += boat.speed * Math.sin(boat.heading) * DT;
  }

  return {DT, HULL_RADIUS, SENSOR_RANGE, clamp, distance, wrap, rayCircleDistance, scanLidar, fitCircle,
    lidarClusters, Tracker, cpaTcpa, OccupancyGrid, astar, lineClear, smoothPath, control, integrate};
})();

if (typeof module !== 'undefined') module.exports = Navigation;
