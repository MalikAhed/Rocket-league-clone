import * as THREE from 'three';

// Match the complete binary vertex, never just position or rounded normals.
// Index order remains identical, including transparent triangle order.
export function exactIndex(geometry) {
 if(geometry.index)return geometry;
 const attributes=Object.entries(geometry.attributes);
 const streams=attributes.map(([,attribute])=>{
  const a=attribute.array,bytes=a.BYTES_PER_ELEMENT;
  const Word=bytes===1?Uint8Array:bytes===2?Uint16Array:Uint32Array;
  return {
   words:new Word(a.buffer,a.byteOffset,a.byteLength/Word.BYTES_PER_ELEMENT),
   stride:attribute.itemSize*bytes/Word.BYTES_PER_ELEMENT
  };
 });
 const count=geometry.attributes.position.count;
 const unique=new Uint32Array(count),indices=new Uint32Array(count);
 const buckets=new Map(),links=new Uint32Array(count);
 let uniqueCount=0;
 function sameVertex(a,b){
  for(const {words,stride} of streams){
   for(let c=0;c<stride;c++)if(words[a*stride+c]!==words[b*stride+c])return false;
  }
  return true;
 }
 for(let v=0;v<count;v++){
  let hash=2166136261;
  for(const {words,stride} of streams){
   const end=(v+1)*stride;
   for(let i=v*stride;i<end;i++)hash=Math.imul(hash^words[i],16777619);
  }
  // Bucket links are one-based so zero terminates the chain. Compare every
  // attribute bit before sharing a vertex even when the hashes match.
  const first=buckets.get(hash)??0;
  let match=first;
  while(match&&!sameVertex(unique[match-1],v))match=links[match-1];
  if(match){indices[v]=match-1;continue;}
  unique[uniqueCount]=v;links[uniqueCount]=first;indices[v]=uniqueCount;
  buckets.set(hash,++uniqueCount);
 }
 const before=attributes.reduce((n,[,a])=>n+a.array.byteLength,0);
 const indexBytes=count*(uniqueCount<=65535?2:4);
 const after=before*uniqueCount/count+indexBytes;
 geometry.userData.exactIndex={beforeVertices:count,afterVertices:count,beforeBytes:before,afterBytes:before};
 if(after>=before)return geometry;
 for(const [name,a]of attributes){
  const array=new a.array.constructor(uniqueCount*a.itemSize);
  for(let i=0;i<uniqueCount;i++){
   const start=unique[i]*a.itemSize;
   array.set(a.array.subarray(start,start+a.itemSize),i*a.itemSize);
  }
  const replacement=new THREE.BufferAttribute(array,a.itemSize,a.normalized);
  replacement.name=a.name;replacement.gpuType=a.gpuType;geometry.setAttribute(name,replacement);
 }
 geometry.setIndex(new THREE.BufferAttribute(uniqueCount<=65535?new Uint16Array(indices):indices,1));
 if(new URLSearchParams(location.search).has('verifyGeometry')){
  // Verify every original attribute bit through the new index, on real assets.
  for(const [name,old]of attributes){
   const a=geometry.attributes[name],stride=old.itemSize*old.array.BYTES_PER_ELEMENT;
   const src=new Uint8Array(old.array.buffer,old.array.byteOffset,old.array.byteLength);
   const dst=new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength);
   for(let v=0;v<count;v++)for(let b=0;b<stride;b++)
    if(src[v*stride+b]!==dst[indices[v]*stride+b])throw new Error(`Vertex data changed: ${name} ${v}`);
  }
  geometry.userData.exactIndexVerified=true;
 }
 geometry.userData.exactIndex={beforeVertices:count,afterVertices:uniqueCount,beforeBytes:before,afterBytes:after};
 return geometry;
}
