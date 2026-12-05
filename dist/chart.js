const HarborChart = (() => {
  const width = 940, height = 530;
  const zones = {
    A: {polygon:[[197,212],[312,159],[433,165],[424,302],[184,291]],label:[267,197],area:3240},
    B: {polygon:[[433,165],[587,177],[564,308],[424,302]],label:[459,189],area:3160},
    C: {polygon:[[587,177],[652,155],[751,204],[704,316],[564,308]],label:[616,196],area:2980},
    D: {polygon:[[184,291],[424,302],[492,306],[450,424],[268,421],[199,379]],label:[240,319],area:3250},
    E: {polygon:[[492,306],[704,316],[662,420],[562,438],[450,424]],label:[530,330],area:3170}
  };
  const shore=[[-500,-500],[1450,-500],[1450,160],[892,153],[705,135],[537,134],[536,150],[481,151],[480,128],[183,124],[121,341],[91,332],[123,211],[118,207],[71,369],[-16,343],[-500,366]];
  const restricted = [[770,146],[848,160],[784,530],[649,530]];
  const eastPier = [[868,146],[893,152],[855,373],[832,369]];
  const dock = [493,143];
  const path = (c, points, close = false) => {
    c.beginPath();
    points.forEach(([x,y], i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
    if (close) c.closePath();
  };
  const stroke = (c, points, color, size = 1, dash = []) => {
    c.save(); path(c,points); c.strokeStyle=color; c.lineWidth=size; c.setLineDash(dash); c.stroke(); c.restore();
  };
  const fill = (c, points, color, border) => {
    path(c,points,true); c.fillStyle=color; c.fill();
    if (border) {c.strokeStyle=border;c.lineWidth=1;c.stroke();}
  };
  function label(c, value, x, y, options = {}) {
    const {size=12,color='#455773',bold=false,align='left',mono=false}=options;
    c.font=`${bold ? 700 : 500} ${size}px ${mono ? 'Consolas, monospace' : 'Segoe UI, sans-serif'}`;
    c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;c.fillText(value,x,y);
  }
  function tag(c,value,x,y,{fillColor='#f9f6eb',border='#7890a9',color='#2e3251',size=12}={}) {
    c.font=`600 ${size}px Segoe UI, sans-serif`;
    const w=c.measureText(value).width+15;
    c.beginPath(); c.roundRect(x,y-10,w,20,4);c.fillStyle=fillColor;c.fill();c.strokeStyle=border;c.lineWidth=1;c.stroke();
    label(c,value,x+7.5,y,{size,color,bold:true});
  }
  function building(c,x,y,w,h,angle=0) {
    c.save();c.translate(x,y);c.rotate(angle);
    c.fillStyle='#8491a4';c.fillRect(4,5,w,h);
    c.fillStyle='#b5bfcb';c.fillRect(0,0,w,h);
    c.strokeStyle='#75869b';c.lineWidth=1;c.strokeRect(0,0,w,h);
    c.fillStyle='#c9d0d8';c.fillRect(2,2,w-4,h/2-2);
    for(let r=9;r<w-6;r+=9) stroke(c,[[r,2],[r,h-2]],'#abb9c7',.65);
    stroke(c,[[0,h/2],[w,h/2]],'#788a9e',.7);c.restore();
  }
  function moored(c,x,y,angle,length,index) {
    c.save();c.translate(x,y);c.rotate(angle);
    const breadth=length*.24;
    fill(c,[[-breadth,length*.48],[-breadth,-length*.23],[0,-length*.51],[breadth,-length*.23],[breadth,length*.48]],'#9eafbf','#5b728a');
    c.fillStyle=index%3 ? '#72859b':'#aaa69d';c.fillRect(-breadth*.67,-length*.16,breadth*1.34,length*.25);
    stroke(c,[[0,-length*.37],[0,length*.4]],'#f6f4eb88',.7);c.restore();
  }
  function base(c) {
    const gradient=c.createLinearGradient(80,100,900,510);
    gradient.addColorStop(0,'#a3c9dc');gradient.addColorStop(1,'#c4dce7');
    c.fillStyle=gradient;c.fillRect(-500,-400,1940,1400);
    for(let x=-400;x<1400;x+=32) stroke(c,[[x,-400],[x,900]],x%160===0?'#42688932':'#42688920');
    for(let y=-384;y<1000;y+=32) stroke(c,[[-450,y],[1400,y]],y%160===0?'#42688932':'#42688920');
    for(let i=0;i<7;i++) {
      c.beginPath();c.moveTo(-95,358+i*19);c.bezierCurveTo(102,606+i*20,477,462+i*20,995,414+i*19);
      c.strokeStyle='#42688920';c.lineWidth=1;c.stroke();
    }
    fill(c,shore,'#b6c0cd','#7e8e9e');
    stroke(c,[[0,112],[183,113],[481,117],[708,125],[894,143],[940,142]],'#8895a5',3);
    stroke(c,[[1,55],[148,53],[320,60],[529,64],[721,74],[945,85]],'#99a7b9',12);
    stroke(c,[[1,55],[148,53],[320,60],[529,64],[721,74],[945,85]],'#4456767e',1,[7,8]);
    stroke(c,[[125,57],[100,117],[67,230],[-5,291]],'#9ba9ba',14);
    stroke(c,[[125,57],[100,117],[67,230],[-5,291]],'#4d607e',.8,[6,8]);
    stroke(c,[[22,27],[26,120],[8,219]],'#9ba9ba',9);
    for(let x=171;x<920;x+=10){stroke(c,[[x,106],[x+4,98]],'#5869875c',1);}
    [[159,12,100,30,.04],[291,15,130,32,.025],[458,12,148,38,.04],[642,21,85,34,.05],[755,21,132,38,.065],[245,74,94,22,.02],[374,77,85,22,.03],[553,78,110,25,.04],[749,91,127,22,.08],[42,74,49,19,0],[34,121,40,52,.21],[-13,247,51,44,.34]].forEach(args=>building(c,...args));
    for(let i=0;i<20;i++) {
      const x=149+i*38, y=104+i*.78;
      c.fillStyle=['#7c8ea4','#8593a0','#697f99','#a49c8e'][i%4];c.fillRect(x,y,8,2.5);
    }
    for(let i=0;i<13;i++) moored(c,204+i*20,141+(i>8 ? 8 : 0),1.57,19+(i%4)*4,i);
    for(let i=0;i<6;i++) moored(c,116+i*7,153-i*2,.3,22+(i%3)*4,i);
    for(let i=0;i<9;i++) moored(c,930-i*7,172+i*8,.35,24+(i%4)*5,i);
    for(let i=0;i<7;i++) moored(c,62-i*8,226+i*14,1.12,25+(i%3)*3,i);
    fill(c,eastPier,'#a8b5c4','#788ba0');
    stroke(c,[[880,159],[844,361]],'#53688378',1,[4,5]);
    label(c,'Port road',176,52,{size:11,color:'#2e3251'});
    label(c,'Fish Market',378,35,{align:'center',color:'#2e3251'});
    label(c,'Cold Storage',529,35,{align:'center',color:'#2e3251'});
    label(c,'West Pier',58,191,{size:12,color:'#2e3251'});
    label(c,'Landing Pier',803,128,{color:'#2e3251'});
    label(c,'Dalian Bay Inner Basin',293,470,{size:19,color:'#496481'});
    label(c,'To Outer Bay',768,464,{size:12,color:'#435978'});
  }

  const units = 10;
  const basin = [[184,149],[748,165],[736,233],[700,342],[668,440],[635,501],
    [119,501],[124,379],[155,275]];

  function inside(x, y, polygon) {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[i], [bx, by] = polygon[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) result = !result;
    }
    return result;
  }

  function edgeDistance(x, y, polygon) {
    let nearest = Infinity;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[j], [bx, by] = polygon[i];
      const dx = bx - ax, dy = by - ay;
      const f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(x - ax - f * dx, y - ay - f * dy));
    }
    return nearest;
  }

  function allowed(point, margin = 0, zone = null) {
    const x = point.x * units, y = point.y * units;
    const limit = margin * units;
    if (!inside(x, y, basin) || edgeDistance(x, y, basin) < limit) return false;
    for (const polygon of [shore, eastPier, restricted]) {
      if (inside(x, y, polygon) || edgeDistance(x, y, polygon) < limit) return false;
    }
    return !zone || (inside(x, y, zones[zone].polygon) && edgeDistance(x, y, zones[zone].polygon) >= limit);
  }

  function zoneAt(point) {
    return Object.keys(zones).find(zone => inside(point.x * units, point.y * units, zones[zone].polygon));
  }

  function coverage(zone) {
    const polygon = zones[zone].polygon;
    const top = Math.ceil(Math.min(...polygon.map(([, y]) => y)) / units + 2.4);
    const bottom = Math.floor(Math.max(...polygon.map(([, y]) => y)) / units - 2.4);
    const lanes = [];
    for (let y = top; y <= bottom; y += 3) {
      let start = null, best = null;
      for (let x = 0; x <= width / units; x++) {
        if (allowed({x, y}, 2.25, zone)) {
          if (start === null) start = x;
        } else if (start !== null) {
          const end = x - 1;
          if (end - start >= 5 && (!best || end - start > best[1] - best[0])) best = [start, end];
          start = null;
        }
      }
      if (best) {
        if (lanes.length % 2) best.reverse();
        lanes.push(best.map(x => ({x, y})));
      }
    }
    return lanes;
  }

  function geography(c, selectedZone) {
    c.save(); path(c, restricted, true); c.clip();
    c.fillStyle = '#3a3a4722'; c.fillRect(620, 135, 240, 410);
    for (let i = 140; i < 860; i += 9) stroke(c, [[610, i], [880, i - 190]], '#2e32516b');
    c.restore();
    stroke(c, [...restricted, restricted[0]], '#53647e', 1.25, [6, 5]);
    c.save(); c.translate(751, 329); c.rotate(-1.29);
    label(c, 'Fishing Channel · Keep Clear', 0, 0, {align:'center', color:'#2e3251', bold:true, size:13});
    c.restore();
    stroke(c, [...basin, basin[0]], '#6e87a0', 1.2, [4, 5]);
    for (const [id, data] of Object.entries(zones)) {
      const active = id === selectedZone;
      fill(c, data.polygon, active ? '#eaf2f660' : '#dceaf045', active ? '#3c617f' : '#586f8b87');
      label(c, `Zone ${id}`, ...data.label, {size: active ? 16 : 13, color: active ? '#24344c' : '#435d7d', bold:true});
    }
    const oil = [[284,207],[311,200],[350,201],[366,214],[355,227],[321,228],[296,222]];
    fill(c, oil, '#e8e3cec4');
    stroke(c, [...oil, oil[0]], '#7f766f', 0.9, [4, 4]);
    label(c, 'Oil slick', 319, 213, {align:'center', size:10, color:'#3a3a47'});
    c.beginPath(); c.arc(...dock, 6, 0, Math.PI * 2); c.strokeStyle='#2e3251'; c.lineWidth=2; c.stroke();
    tag(c, 'Service Dock', dock[0] + 11, dock[1], {color:'#2e3251', border:'#9a9295', size:11});
  }

  const px = point => [point.x * units, point.y * units];

  function route(c, points, color, size, dash = []) {
    if (points.length > 1) stroke(c, points.map(px), color, size, dash);
  }

  function waypoint(c, point, mark, color) {
    const [x, y] = px(point);
    c.beginPath(); c.arc(x, y, 10, 0, Math.PI * 2); c.fillStyle = '#f8f5eb'; c.fill();
    c.strokeStyle = color; c.lineWidth = 1.9; c.stroke();
    label(c, mark, x, y, {size:10, color, bold:true, align:'center', mono:true});
  }

  function obstacle(c, object) {
    const [x, y] = px(object);
    c.save();
    c.translate(x, y);
    c.beginPath(); c.arc(0, 0, object.r * units, 0, 2 * Math.PI);
    c.fillStyle = object.moving ? '#e8e3ced9' : '#e8e3ce95'; c.fill();
    c.strokeStyle = object.moving ? '#544d60' : '#615c65'; c.lineWidth = 1.15; c.stroke();
    if (object.moving) {
      c.rotate(Math.atan2(object.vy, object.vx));
      fill(c, [[9,0],[-6,-4],[-4,0],[-6,4]], '#2e3251');
    } else {
      c.rotate(Math.PI / 4); c.fillStyle = '#514b5d'; c.fillRect(-2.5, -2.5, 5, 5);
    }
    c.restore();
  }

  function vessel(c, boat) {
    const [x, y] = px(boat);
    c.save(); c.translate(x, y); c.rotate(boat.heading);
    c.beginPath(); c.arc(0, 0, 15, 0, 2 * Math.PI); c.fillStyle='#eaf1f3'; c.fill(); c.strokeStyle='#2e3251'; c.stroke();
    fill(c, [[11,0],[-6,-6],[-3,0],[-6,6]], '#2e3251'); c.restore();
    tag(c, 'R1', x + 18, y, {color:'#2e3251', border:'#526f8c', size:10});
  }

  function focusCamera(model, w, h) {
    let x = model.boat.x * units, y = model.boat.y * units;
    let horizontal = 302, vertical = 193;
    if (model.zone) {
      const polygon = zones[model.zone].polygon;
      const xs = polygon.map(([u]) => u), ys = polygon.map(([, v]) => v);
      const left = Math.min(...xs), right = Math.max(...xs);
      const top = Math.min(...ys), bottom = Math.max(...ys);
      x = (left + right) / 2;
      y = (top + bottom) / 2;
      horizontal = right - left + 76;
      vertical = bottom - top + 62;
    } else {
      const next = model.route[1] ?? model.goal;
      if (next) {
        const dx = next.x * units - x, dy = next.y * units - y;
        const lead = Math.min(.4, 65 / Math.max(1, Math.hypot(dx, dy)));
        x += dx * lead;
        y += dy * lead;
      }
    }
    const scale = Math.min(w / horizontal, h / vertical, 3.8);
    return {x: x - w / (2 * scale), y: y - h / (2 * scale), scale};
  }

  function drawFocus(c, model, camera, w, h) {
    const {x, y, scale} = camera;
    const project = ([u, v]) => [(u - x) * scale, (v - y) * scale];
    const locate = point => project(px(point));
    const visible = ([u, v], padding = 0) => u >= padding && v >= padding && u <= w - padding && v <= h - padding;
    const line = (points, color, thickness, dash) => {
      if (points.length > 1) stroke(c, points.map(locate), color, thickness, dash);
    };
    const polygon = (points, color, border) => fill(c, points.map(project), color, border);
    const {grid, cells, original, detour} = model.focus;

    const water = c.createLinearGradient(0, 0, w, h);
    water.addColorStop(0, '#a3c9dc');
    water.addColorStop(1, '#c6dee9');
    c.fillStyle = water;
    c.fillRect(0, 0, w, h);
    const cell = units * scale;
    for (let u = Math.floor(x / units); (u * units - x) * scale < w; u++) {
      const sx = (u * units - x) * scale;
      stroke(c, [[sx, 0], [sx, h]], u % 5 ? '#42688923' : '#4268894a');
    }
    for (let v = Math.floor(y / units); (v * units - y) * scale < h; v++) {
      const sy = (v * units - y) * scale;
      stroke(c, [[0, sy], [w, sy]], v % 5 ? '#42688923' : '#4268894a');
    }
    polygon(shore, '#bac5cf', '#788ba0');
    polygon(eastPier, '#a8b5c4', '#788ba0');
    c.save();
    path(c, restricted.map(project), true); c.clip();
    c.fillStyle = '#8895a53d'; c.fillRect(0, 0, w, h);
    for (let at = 0; at < w + h; at += 8) stroke(c, [[at, 0], [at - h, h]], '#43597870');
    c.restore();
    stroke(c, [...restricted, restricted[0]].map(project), '#52667e', 1.25, [5, 5]);
    if (model.zone) {
      const area = zones[model.zone].polygon;
      polygon(area, '#edf4f63d');
      stroke(c, [...area, area[0]].map(project), '#537b98', 1.8, [6, 4]);
    } else stroke(c, [...basin, basin[0]].map(project), '#536f8b', 1.5, [5, 5]);
    if (cells) {
      c.fillStyle = '#e8e3ceb5';
      c.strokeStyle = '#69627455';
      c.lineWidth = 1;
      for (let id = 0; id < cells.length; id++) {
        if (!cells[id] || grid.chart[id]) continue;
        const [u, v] = locate(grid.point(id));
        if (u < -cell || u > w + cell || v < -cell || v > h + cell) continue;
        c.fillRect(u - cell / 2, v - cell / 2, cell, cell);
        c.strokeRect(u - cell / 2, v - cell / 2, cell, cell);
      }
    }
    for (const lane of model.lanes) line(lane, '#59778f85', 1.5, [4, 6]);
    line(original, '#536276', 2, [7, 5]);
    line(model.track, '#eef5f8ba', 6);
    line(model.track, '#2e3251', 3);
    line(model.route, '#f5f9fae8', detour ? 6 : 4, [8, 5]);
    line(model.route, '#315f81', detour ? 3.4 : 2.4, [8, 5]);

    const boat = locate(model.boat);
    if (model.scan) {
      for (const ray of model.scan) {
        if (ray.hit) stroke(c, [boat, locate(ray)], '#2d567648', 1);
      }
    }
    const hazardTags = [];
    for (const object of model.objects) {
      const point = locate(object);
      const [u, v] = point;
      const r = object.r * cell;
      c.save();
      c.translate(u, v);
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2);
      c.fillStyle = '#e5ddc6'; c.fill();
      c.lineWidth = 2; c.strokeStyle = '#635669'; c.stroke();
      c.rotate(object.moving ? Math.atan2(object.vy, object.vx) : Math.PI / 4);
      if (object.moving) fill(c, [[9,0],[-6,-4],[-4,0],[-6,4]], '#2e3251');
      else { c.fillStyle = '#3a3a47'; c.fillRect(-3.5, -3.5, 7, 7); }
      c.restore();
      if (visible(point, 38)) hazardTags.push({object, point, r});
    }
    if (model.scan) {
      c.fillStyle = '#2d5676';
      for (const ray of model.scan) {
        if (!ray.hit) continue;
        const [u, v] = locate(ray);
        c.beginPath(); c.arc(u, v, 2, 0, Math.PI * 2); c.fill();
      }
    }
    if (model.goal) {
      const point = locate(model.goal);
      if (visible(point, 12)) {
        const [u, v] = point;
        const text = model.focus.label;
        c.beginPath(); c.arc(u, v, 10.5, 0, Math.PI * 2);
        c.fillStyle = '#f9f6eb'; c.fill(); c.strokeStyle = '#2e3251'; c.lineWidth = 2; c.stroke();
        label(c, model.zone ? 'W' : 'G', u, v, {size:11, align:'center', bold:true});
        tag(c, text, Math.max(8, Math.min(w - text.length * 7 - 17, u + 15)), v - 22, {size:11});
      }
    }
    const [bx, by] = boat;
    c.save(); c.translate(bx, by); c.rotate(model.boat.heading);
    c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2);
    c.fillStyle = '#eef5f8'; c.fill(); c.strokeStyle = '#2e3251'; c.lineWidth = 2; c.stroke();
    fill(c, [[11,0],[-6,-6],[-3,0],[-6,6]], '#2e3251'); c.restore();
    tag(c, 'R1', bx - 14, by - 27, {size:11, border:'#526f8c'});
    if (model.cursor) {
      const [u, v] = locate(model.cursor);
      stroke(c, [[u - 10, v], [u + 10, v]], '#2e3251', 1.5);
      stroke(c, [[u, v - 10], [u, v + 10]], '#2e3251', 1.5);
    }

    const nearestHazard = hazardTags.reduce((best, item) => !best
      || Math.hypot(item.point[0] - bx, item.point[1] - by) < Math.hypot(best.point[0] - bx, best.point[1] - by) ? item : best, null);
    if (nearestHazard) {
      const [u, v] = nearestHazard.point;
      const text = nearestHazard.object.moving ? 'Moving traffic' : 'Floating obstacle';
      const tx = Math.max(12, Math.min(w - 119, u + 18));
      const ty = v + nearestHazard.r + 38 < h - 31 ? v + nearestHazard.r + 27 : v - nearestHazard.r - 22;
      stroke(c, [[u, v + Math.sign(ty - v) * nearestHazard.r], [tx + 6, ty]], '#635669', 1.15);
      tag(c, text, tx, ty, {fillColor:'#f1ead8', border:'#817482', size:11});
    }
    if (detour && model.route.length > 2) {
      const point = locate(model.route[Math.floor(model.route.length / 2)]);
      if (visible(point, 30)) {
        const [u, v] = point;
        const ty = by < v - 12 ? v + 27 : v - 31;
        const tx = Math.max(10, Math.min(w - 82, u + 10));
        stroke(c, [[u, v], [tx + 5, ty]], '#315f81', 1.15);
        tag(c, 'A* detour', tx, ty, {fillColor:'#e8f2f7', border:'#527a98', size:11});
      }
    }
    c.beginPath(); c.arc(28, 29, 15, 0, Math.PI * 2);
    c.fillStyle = '#f9f6ebf0'; c.fill(); c.strokeStyle = '#7189a1'; c.stroke();
    fill(c, [[28,20],[24,34],[28,31],[32,34]], '#2e3251');
    label(c, 'N', 28, 51, {size:11, align:'center', bold:true, color:'#2e3251'});
    const bar = 5 * cell;
    stroke(c, [[19,h-26],[19,h-21],[19+bar,h-21],[19+bar,h-26]], '#375370', 1.6);
    label(c, '5 sim m', 19+bar/2, h-36, {size:11, align:'center', color:'#2e3251', mono:true});
    label(c, model.zone ? `ZONE ${model.zone} ZOOM` : 'VESSEL FOCUS', w-16, h-23,
      {align:'right', size:11, color:'#3a516b', bold:true, mono:true});
  }

  function mount(canvas, onPick) {
    const context = canvas.getContext('2d');
    const background = document.createElement('canvas');
    background.width = width * 2; background.height = height * 2;
    const backing = background.getContext('2d');
    backing.scale(2, 2); base(backing);
    let snapshot, camera;
    function draw(model = snapshot) {
      if (!model) return;
      snapshot = model;
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const c = context;
      if (model.focus) {
        camera = focusCamera(model, box.width, box.height);
        c.setTransform(w / box.width, 0, 0, h / box.height, 0, 0);
        drawFocus(c, model, camera, box.width, box.height);
        return;
      }
      camera = null;
      c.setTransform(w / width, 0, 0, h / height, 0, 0);
      c.drawImage(background, 0, 0, width, height);
      geography(c, model.zone);
      for (const lane of model.lanes) route(c, lane, '#49678899', 1.7, [5, 5]);
      route(c, model.preview, '#486786', 1.7, [7, 5]);
      route(c, model.track, '#e8eef3', 6);
      route(c, model.track, '#2e3251', 2.65);
      route(c, model.route, '#355b7b', 2, [7, 4]);
      for (const object of model.objects) obstacle(c, object);
      if (model.scan && model.boat) {
        const [x, y] = px(model.boat);
        c.beginPath(); c.arc(x, y, 18 * units, 0, 2 * Math.PI);
        c.strokeStyle='#375c8270'; c.lineWidth=1.15; c.stroke();
        for (const ray of model.scan) {
          if (!ray.hit) continue;
          const [u, v] = px(ray);
          c.fillStyle='#355b7b'; c.fillRect(u - 1.2, v - 1.2, 2.4, 2.4);
        }
      }
      if (model.start) waypoint(c, model.start, 'S', '#315576');
      if (model.goal) waypoint(c, model.goal, model.zone ? 'W' : 'G', '#4c4b61');
      if (model.boat) vessel(c, model.boat);
      if (model.cursor) {
        const [x, y] = px(model.cursor);
        stroke(c, [[x - 11, y], [x + 11, y]], '#2e3251', 1.3);
        stroke(c, [[x, y - 11], [x, y + 11]], '#2e3251', 1.3);
      }
      c.beginPath(); c.arc(28, 28, 15, 0, 2 * Math.PI); c.fillStyle='#f9f6ebf0'; c.fill();
      c.strokeStyle='#7189a1'; c.stroke();
      fill(c, [[28,19],[24,33],[28,30],[32,33]], '#2e3251'); label(c, 'N', 28, 50, {size:11, align:'center', color:'#2e3251'});
      stroke(c, [[20,493],[20,500],[120,500],[120,493]], '#375370', 1.4);
      label(c, '10 sim m', 70, 484, {size:10, align:'center', color:'#2e3251', mono:true});
      label(c, 'Harbor schematic', width - 14, height - 18, {align:'right', size:11, color:'#435d7d'});
    }
    new ResizeObserver(() => draw()).observe(canvas);
    canvas.addEventListener('click', event => {
      const box = canvas.getBoundingClientRect();
      const x = event.clientX - box.left, y = event.clientY - box.top;
      onPick(camera ? {x: (x / camera.scale + camera.x) / units, y: (y / camera.scale + camera.y) / units}
        : {x: x / box.width * width / units, y: y / box.height * height / units});
    });
    return draw;
  }

  return {width: width / units, height: height / units, zones, dockApproach: {x: 49, y: 18}, allowed, zoneAt, coverage, mount};
})();

if (typeof module !== 'undefined') module.exports = HarborChart;
