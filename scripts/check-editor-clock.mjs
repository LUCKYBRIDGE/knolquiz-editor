import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const scope = {};
for (const path of ['test-physics-utils','test-runtime']) {
  new Function('window', readFileSync(new URL('../public/jumpmap-editor/'+path+'.js',import.meta.url),'utf8'))(scope);
}
const {createPhysicsClock} = scope.JumpmapTestRuntime;
const api = scope.JumpmapTestPhysicsUtils;
const obstacles = api.collectObstacleBounds({ objects:[{hitboxes:[{x:0,y:500,w:2400,h:2}]}], localPointToWorld:(x,y)=>({x,y}) });
function replay(hz) {
  const clock = createPhysicsClock();
  const playerState = Object.assign(api.createPlayerState(),{x:20,y:480,onGround:true});
  const trace=[];
  for (let frame=0; frame <= hz*3; frame++) {
    const ticks = clock.advance(1000*frame/hz);
    for(let t=0;t<ticks;t++) {
      playerState.input.right=true;
      playerState.input.jumpQueued=[10,22].includes(trace.length);
      api.stepPlayerState({playerState,obstacles,dt:1/60,metrics:{width:12,height:20,footInset:1},moveSpeed:378,
        physics:{jumpSpeed:1100,jumpHeight:240,fallSpeed:840},map:{width:2400,height:800}});
      trace.push([playerState.x,playerState.y,playerState.jumpsUsed,playerState.onGround]);
    }
  }
  assert.equal(trace.length,180);
  assert.ok(trace.some(([, ,j])=>j===2));
  assert.ok(playerState.onGround);
  return trace;
}
const reference = replay(60);
for(const hz of [30,90,120,144]) assert.deepEqual(replay(hz),reference);
const clock = createPhysicsClock();
assert.equal(clock.advance(0),0);
assert.equal(clock.advance(10),0);
assert.equal(clock.advance(10),0);
assert.equal(clock.advance(5),0);
assert.equal(clock.advance(3000),6);
clock.reset();
assert.equal(clock.advance(6000),0);
assert.equal(clock.advance(6001),0);
console.log('PASS 30/60/90/120/144Hz, identical 180 ticks, pause and backlog cap');
