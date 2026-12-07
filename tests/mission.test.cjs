const test = require('node:test');
const assert = require('node:assert/strict');
const {Mission, makeMission, sample} = require('../dist/mission.js');
const {distance} = require('../dist/navigation.js');
const chart = require('../dist/chart.js');

function finish(mission) {
  for (let i = 0; i < 9000 && mission.phase === 'running'; i++) mission.step();
  assert.equal(mission.phase, 'finished', mission.events[0]?.title);
  assert.ok(mission.minClearance > 0, 'the vessel maintains clearance from obstacles');
}

test('a transit which is inside only the inflated margin rejoins and reaches the destination', () => {
  const goal = {x: 65, y: 35};
  const mission = makeMission('transit', {start: {x: 34, y: 25}, goal, traffic: true, seed: 2026});
  finish(mission);
  assert.ok(distance(mission.boat, goal) < 1.15);
  assert.ok(mission.events.some(event => event.title === 'Rejoining the route'));
});

test('the crossing-traffic example yields and reaches the destination', () => {
  const mission = makeMission('transit', {...sample, traffic: true, seed: 2026});
  finish(mission);
  assert.ok(mission.yieldSteps > 0);
  assert.equal(mission.result.outcome, 'Destination reached');
});

test('all five planned zones support a complete sweep and a return outside the zone fence', () => {
  for (const zone of Object.keys(chart.zones)) {
    const mission = makeMission('sweep', {zone, traffic: false});
    finish(mission);
    assert.equal(mission.coveredLanes.size, mission.lanes.length, `Zone ${zone}`);
    const result = mission.result;
    assert.ok(mission.requestReturn());
    finish(mission);
    assert.ok(distance(mission.boat, chart.dockApproach) < 1.15);
    assert.equal(mission.result, result);
  }
});

test('the previous Zone B blockage leaves a valid return with a random obstacle', () => {
  const mission = makeMission('sweep', {zone: 'B', seed: 558100402});
  finish(mission);
  assert.equal(mission.spawned, 1);
  assert.ok(mission.requestReturn());
  finish(mission);
  assert.ok(mission.atDock);
  assert.ok(distance(mission.boat, chart.dockApproach) <= 1.15);
});

test('a blocked dock approach cannot be skipped or marked as reached', () => {
  const mission = new Mission({
    start: {x: 52.92, y: 27.93},
    goals: [{x: 54, y: 28}],
    zone: 'B',
    traffic: false,
    scene: {obstacles: [{x: 46.74, y: 19.56, r: 0.85}]}
  });
  assert.ok(mission.requestReturn());
  for (let i = 0; i < 300 && mission.phase === 'running'; i++) mission.step();
  assert.equal(mission.phase, 'failed');
  assert.equal(mission.events[0].title, 'Return blocked');
  assert.equal(mission.atDock, false);
  assert.ok(distance(mission.boat, chart.dockApproach) > 1.15);
  assert.ok(!mission.events.some(({title}) => title === 'Service dock reached' || title === 'Sweep waypoint skipped'));
});

test('new narrow-zone missions generate their own obstacle schedule', (context) => {
  const random = context.mock.method(Math, 'random');
  random.mock.mockImplementationOnce(() => 0.25);
  const first = makeMission('sweep', {zone: 'B'});
  random.mock.mockImplementationOnce(() => 0.75);
  const second = makeMission('sweep', {zone: 'B'});

  assert.notEqual(first.nextHazardAt, second.nextHazardAt);
  for (const mission of [first, second]) {
    finish(mission);
    assert.equal(mission.spawned, 1);
    assert.ok(mission.events.some(event => event.title === 'Floating obstacle appeared'));
  }
});

test('manual takeover drives the same vessel and resumes as a paused automatic mission', () => {
  const mission = makeMission('transit', {...sample, traffic: false});
  assert.ok(mission.setManual(true));
  mission.drive = 'forward';
  for (let i = 0; i < 14; i++) mission.step();
  assert.ok(distance(mission.boat, sample.start) > 0.75);
  assert.ok(mission.setManual(false));
  assert.equal(mission.phase, 'paused');
  mission.setPaused(false);
  finish(mission);
});

test('an occupied hull cell is not cleared to recover a route', () => {
  const mission = new Mission({start: {x: 15, y: 15}, goals: [{x: 25, y: 15}], traffic: false});
  const position = mission.grid.cell(mission.boat);
  mission.grid.logOdds[mission.grid.id(position.x, position.y)] = 4;
  const blocked = mission.grid.inflated(mission.extraClearance);
  mission.replan(blocked);
  assert.equal(mission.rejoin, null);
  assert.equal(mission.route.length, 0);
});
