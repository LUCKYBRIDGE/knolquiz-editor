// node scripts/check-obstacle-shapes.mjs [path to a reference physics file]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';

function load(path) {
  const scope = {};
  new Function('window', readFileSync(path,'utf8'))(scope);
  return scope;
}
const file = name => new URL('../public/jumpmap-editor/'+name+'.js',import.meta.url);
const {obstacleShape,cloneHitboxes} = load(file('hitbox-utils')).JumpmapHitboxUtils;
const {localPointToWorld} = load(file('geometry-utils')).JumpmapGeometryUtils;
const physics = load(file('test-physics-utils')).JumpmapTestPhysicsUtils;
const map = JSON.parse(readFileSync(new URL('../save_map/jumpmap-01.json',import.meta.url)));
const crop = {x:15,y:7,w:101,h:57};
const build = (api,objects) => api.collectObstacleBounds({objects,localPointToWorld});
for (const kind of ['rise','fall','block','ledge','stairs']) {
  const boxes = obstacleShape(kind,crop,6);
  assert.deepEqual(cloneHitboxes(boxes), boxes);
  for (const flipH of [true,false]) {
    const obj = {x:10,y:10,scale:2,rotation:90,flipH,crop,hitboxes:boxes};
    const list = build(physics,[obj]).list;
    assert.equal(list.length,kind==='stairs'?6:1);
    assert.equal(Math.round(Math.max(...list.map(b=>b.x2))),10);
    assert.equal(Math.round(Math.min(...list.map(b=>b.y1))),flipH?-192:10);
  }
}
for (let n=2;n<=12;n++) {
  const stairs = obstacleShape('stairs',crop,n);
  let x = crop.x;
  assert.equal(stairs.length,n);
  for (const box of stairs) {
    assert.equal(box.x,x);
    assert.equal(box.y+box.h,crop.y+crop.h);
    assert.ok(box.w>0 && box.h>0);
    x += box.w;
  }
  assert.equal(x,crop.x+crop.w);
}
for (const n of [1,2.5,13,NaN]) assert.deepEqual(obstacleShape('stairs',crop,n),[]);
assert.deepEqual(obstacleShape('stairs',{...crop,w:2},3),[]);
const metrics = { width:map.playerHitbox.width*map.playerScale, height:map.playerHitbox.height*map.playerScale };
const obstacles = build(physics,map.objects);
const options = {maxUp:5,maxDown:6,playerHitboxPolygon:map.playerHitboxPolygon};
const probes = obstacles.list.flatMap(box=>[0,.5,1].map(t=>({
  x:box.x1+(box.x2-box.x1)*t-metrics.width/2,y:box.y1-metrics.height
})));
const run = (api,index,points) => points.map(p=>api.detectGroundSupport(p,metrics,index,options));
const result = run(physics,obstacles,probes);
assert.ok(result.some(Number.isFinite));
assert.deepEqual(run(physics,obstacles,probes), result);
assert.ok(obstacles._groundSnapCacheLegacy.size <= 320);
console.log('PASS',obstacles.list.length,'hitboxes,',result.length,'ground probes');
if (process.argv[2]) {
  const ref = load(resolve(process.argv[2])).JumpmapTestPhysicsUtils;
  const original = build(ref,map.objects);
  assert.deepEqual(run(ref,original,probes),result);
  console.log('Reference ground contacts match');
  const batch = probes.filter((p,i)=>Number.isFinite(result[i])).slice(0,80);
  for (const [api,idx,name] of [[ref,original,'reference'],[physics,obstacles,'editor']]) {
    run(api,idx,batch);
    const times = [];
    for(let i=0;i<11;i++) {
      const start = performance.now();
      run(api,idx,batch);
      times.push(performance.now()-start);
    }
    console.log(name,batch.length,'repeated probes, median ms:',times.sort((a,b)=>a-b)[5].toFixed(3));
  }
}
