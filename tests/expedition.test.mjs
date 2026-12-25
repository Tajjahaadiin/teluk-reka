import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeLog, home, signals, ready, within } from '../src/expedition.ts'
import { route, start, stops, advance, walkable } from '../src/sceneNavigation.ts'

test('radio rejects corrupted records, duplicate capsules and premature finales',()=>{
  assert.deepEqual(decodeLog('!'),{ids:[],finished:false})
  assert.deepEqual(decodeLog('{"ids":["west","west","fake"],"finished":true}'),{ids:['west'],finished:false})
  const ids=signals.map(s=>s.id)
  assert.equal(ready(ids,2),false)
  assert.equal(ready(ids.slice(1),3),false)
  assert.equal(ready(ids,3),true)
  assert.deepEqual(decodeLog(JSON.stringify({ids,finished:true})),{ids,finished:true})
})

test('a complete expedition crosses all four sectors on foot and returns to the captain',()=>{
  let p=start
  for(const goal of [signals[0],signals[1],stops[0],signals[2],stops[1],signals[3],stops[2],{target:home}]){
    const path=route(p,goal.target)
    assert.ok(path.length,`no route ${p} to ${goal.target}`)
    for(let i=0;path.length && i<1000;i++){
      p=advance(p,path,.21)
      assert.ok(walkable(p),`left the path at ${p}`)
    }
    assert.ok(within(p,goal.target,.01))
  }
})
