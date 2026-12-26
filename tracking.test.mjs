import assert from 'node:assert/strict'
import {Tracker} from './tracking.mjs'
import {readFileSync} from 'node:fs'

function face(x){
 return Array.from({length:478},(_,i)=>({x:x+Math.cos(i)*.12,y:.5+Math.sin(i)*.18}))
}
function frame(...people){
 return {
  faceLandmarks:people.map(([x])=>face(x)),
  faceBlendshapes:people.map(([,l,r=l])=>({categories:[
    {categoryName:'mouthSmileLeft',score:l},{categoryName:'mouthSmileRight',score:r}
  ]}))
 }
}
let t=new Tracker(),now=0
const count=(input,live=true,threshold=.55)=>t.update(input,640,480,threshold,live,now+=33).reduce((a,b)=>{a[b[4]]++;return a},[0,0,0])
const positive=frame([.3,.9]),neutral=frame([.3,.02])
assert.deepEqual(count(neutral),[1,2,0])
assert.deepEqual(count(positive),[1,2,0])
assert.deepEqual(count(neutral),[1,2,0])
assert.deepEqual(count(positive),[1,2,0])
assert.deepEqual(count(positive),[1,2,1])
assert.deepEqual(count(frame()),[0,0,0])
assert.deepEqual(count(frame([.3,1,.05]),false),[1,2,0])
assert.deepEqual(count(frame([.3,.6]),false,.75),[1,2,0])
assert.deepEqual(count(frame([.3,.6]),false,.35),[1,2,1])
assert.deepEqual(count(frame([.3,.9],[.7,0])),[2,4,0])
assert.deepEqual(count(frame([.7,0],[.3,.9])),[2,4,1])
now+=1800
assert.deepEqual(count(positive),[1,2,0])
console.log('Tracker checks passed')
if(process.argv[2]){
 const frames=JSON.parse(readFileSync(process.argv[2]))
 t=new Tracker()
 for(const f of frames)console.log(count(f))
}
