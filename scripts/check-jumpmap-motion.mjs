// Run from any of the three repositories with node scripts/check-jumpmap-motion.mjs
import {existsSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../',import.meta.url);
const editor = existsSync(new URL('public/jumpmap-editor/test-physics-utils.js', root));
const base = editor ? 'public/jumpmap-editor/' :
  (existsSync(new URL('games/knol-jump/assets/runtime/',root)) ? 'games/knol-jump/' : '')+'assets/runtime/';
const source = file => readFileSync(new URL(base + file,root),'utf8');
globalThis.window = {};
new Function('window', source(editor ? 'test-physics-utils.js' : 'jumpmap-test-physics-utils.js'))(window);
const legacy = window.JumpmapTestPhysicsUtils;
const engines = [legacy];
if (!editor) {
  // The standalone game can have no package.json. Load its browser ES module as ESM.
  const mod = await import('data:text/javascript;base64,'+Buffer.from(source('jumpmap-runtime-physics.js')).toString('base64'));
  engines.push(mod.JumpmapRuntimePhysics);
  delete window.JumpmapTestPhysicsUtils; // exercise the shared engine without silent fallback
}
const localPointToWorld = (x,y) => ({x,y});
const rect = (x,y,w,h) => ({x,y,w,h});
const metrics = {width:12,height:20,footInset:1};
const near = (a,b) => assert.ok(Math.abs(a-b)<0.001, a+' != '+b);
function run(api) {
  const build = hitboxes => api.collectObstacleBounds({objects:[{hitboxes}],localPointToWorld});
  const solve = (vertical,from,to,boxes,options={}) => {
    const axis = vertical ? 'y':'x';
    const playerState = {x:0,y:0,vx:0,vy:0,[axis]:from,['v'+axis]:Math.sign(to-from)*1100};
    const fn = vertical ? api.resolveVertical : api.resolveHorizontal;
    const obstacles = build(boxes);
    const hit = api === legacy ? fn(playerState,to,metrics,obstacles,options)
      : fn({playerState,metrics,obstacles,options,[vertical?'nextY':'nextX']:to});
    assert.equal(playerState[axis],from);
    return hit;
  };
  const thin = rect(-10,45,40,1);
  const landing = solve(true,0,150,[rect(-10,120,40,20),thin]);
  assert.ok(landing.landed);
  near(landing.y,25);
  const ceiling = solve(true,120,-10,[thin]);
  assert.ok(ceiling.hitCeiling);
  near(ceiling.y,46);
  const wall = rect(40,-5,1,40);
  near(solve(false,0,120,[wall]).x,28);
  near(solve(false,120,0,[wall]).x,41);
  near(solve(false,0,120,[rect(40,18,1,8)]).x,120); // tangent contact
  near(solve(true,0,30,[rect(0,45,12,2)]).y,25); // coincident side edges
  near(solve(true,0,140,[thin],{playerHitboxPolygon:{points:[{x:0,y:0},{x:1,y:0},{x:.5,y:1}]}}).y,25);
  assert.equal(solve(false,0,5,[rect(15,16,40,16)],{allowStepUp:true,stepHeight:5}).stepped,true);
  const obstacles = build([rect(-100,500,1400,2),rect(680,300,2,200)]);
  const trace = [];
  for (const hz of [30,60,120]) {
    const ps = Object.assign(api.createPlayerState(),{x:60,y:480,onGround:true});
    for(let frame=0;frame<hz*3;frame++){
      ps.input.right = frame < hz*2;
      ps.input.jumpQueued = frame === 2 || frame === Math.floor(hz*.25) || frame === Math.floor(hz*.35);
      api.stepPlayerState({playerState:ps,dt:1/hz,metrics,obstacles,
        physics:{moveSpeed:420,jumpSpeed:1100,fallSpeed:840,jumpHeight:240},
        moveSpeed:420,map:{width:1200,height:800},localPointToWorld});
      assert.ok(Number.isFinite(ps.x) && ps.y <= 480.001 && ps.jumpsUsed<=2);
      assert.equal(ps.input.jumpQueued,false);
      trace.push([ps.x,ps.y,ps.onGround,ps.jumpsUsed]);
    }
    assert.ok(ps.onGround);
  }
  assert.ok(trace.some(row=>row[3]===2));
  assert.ok(obstacles.index.ranges.size <= 64);
  return trace;
}
const reference = run(legacy);
for (const api of engines.slice(1)) assert.deepEqual(run(api),reference);
console.log('PASS: thin surfaces, aligned edges, polygon, step,',reference.length,'frames per engine;',engines.length,'engine(s)');
