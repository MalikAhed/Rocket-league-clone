import {performanceSettings,setupPerformanceSettings} from './performance-settings.js';
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { addArena } from './arena.js';
import { createPlay } from './rocket-play.js?v=pages-performance-2';
import {setupBindings} from './bindings.js';
import {addScenery} from './scenery.js';
import {originalGround} from './recovered-ground.js';
import {addOriginalDaylight} from './original-environment.js';
import {sourceAssets} from './source-materials.js';
import {createParkToneMapper} from './park-tonemapping.js';
import {updateNetTime} from './recovered-net.js';
import {setDetailReflection,updateDetailTime} from './recovered-details.js';
import {createFrameMeter} from './frame-meter.js';
import {createRenderScheduler} from './render-scheduler.js';
import {createQualityPresets} from './quality-presets.js';
import {loadGeometryLODs} from './quality-lod-cache.js';
import {createGameMenu} from './game-menu.js?v=map-only-1';
import {optimizeSceneUniforms} from './compact-uniforms.js';
setupBindings();
const gameMenu=createGameMenu();
const canvas=document.querySelector('#scene');
const viewport=document.querySelector('#viewport');
const params=new URLSearchParams(location.search);
const benchmarkMode=params.has('benchmarkPresets');
let benchmarkRunning=false;
if(benchmarkMode){viewport.style.width='1280px';viewport.style.height='684px';viewport.style.flex='none';viewport.style.minHeight='684px';}
const status=document.querySelector('#status');
let sceneReady=false;
canvas.dataset.loadState='loading';canvas.dataset.shaderErrors='0';
function loadFailed(error){
 gameMenu.error(error);
 canvas.dataset.loadState='error';status.hidden=false;
 status.textContent=`Unable to finish loading: ${error.message??error}`;console.error(error);
}
function progress(text){
 status.textContent=text;
 gameMenu.progress(text);
}
// Geometry is drawn into the HDR target (samples=0). The canvas receives only
// a full-screen color resolve; canvas MSAA cannot smooth the scene's edges.
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
canvas.dataset.canvasMsaa=String(renderer.getContext().getContextAttributes().antialias);
renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
 canvas.dataset.shaderErrors=String(Number(canvas.dataset.shaderErrors)+1);
 loadFailed(new Error(`Map shader failed: ${gl.getProgramInfoLog(program)} ${gl.getShaderInfoLog(vertex)} ${gl.getShaderInfoLog(fragment)}`));
};
const renderScaleOverride=Number(new URLSearchParams(location.search).get('scale'));
renderer.setPixelRatio(renderScaleOverride>=.4&&renderScaleOverride<=1?renderScaleOverride:new URLSearchParams(location.search).has('reference')?.85:performanceSettings.scale);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=false;
renderer.setClearColor('#9eb7c9');
const parkToneMapper=createParkToneMapper(renderer);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(42,1,.1,1000);
const controls=new OrbitControls(camera,canvas);
let free=false;let dragging=false;let yaw=0;let pitch=0;const keys=new Set();
let play,ground;
const referenceMode=params.has('reference');
const mapOnly=params.has('mapOnly');
function referenceView(){
 if(play?.active)playButton.click();
 free=false;keys.clear();controls.enabled=true;controls.enableDamping=false;
 camera.up.set(0,1,0);camera.fov=65;camera.position.set(-27,9,-51);
 controls.target.set(17,3,35);camera.updateProjectionMatrix();controls.update();
 hint.textContent='Reference view · Blue-side right corner · Drag to inspect';
}
controls.enableDamping=true; controls.minDistance=8; controls.maxDistance=260;
controls.maxPolarAngle=Math.PI*.49;
function reset(){
 const distance=viewport.clientWidth/viewport.clientHeight<.9?215:145;
 camera.position.set(distance*.52,distance*.65,distance*.62);
 controls.target.set(0,0,0);controls.update();
}
function resize(){
 renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
 camera.aspect=viewport.clientWidth/viewport.clientHeight;camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewport);resize();reset();
document.querySelector('#render-scale').addEventListener('change',e=>{renderer.setPixelRatio(Number(e.target.value));resize();});
for(const option of document.querySelector('#render-scale').options)option.selected=Number(option.value)===renderer.getPixelRatio();
let fpsCap=performanceSettings.cap,lastFrame=0;
const fpsInput=document.querySelector('#fps-cap');fpsInput.value=fpsCap;
fpsInput.addEventListener('change',()=>{fpsCap=Math.max(0,Math.min(1000,Number(fpsInput.value)||0));fpsInput.value=fpsCap;lastFrame=0;});
fpsInput.addEventListener('input',()=>{fpsCap=Math.max(0,Math.min(1000,Number(fpsInput.value)||0));lastFrame=0;});
document.querySelector('#fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.querySelector('#reset').addEventListener('click',()=>{
 keys.clear();dragging=false;
 if(play?.active){play.reset();return;}
 if(free){camera.position.set(0,2.2,30);yaw=0;pitch=0;updateLook();}else reset();
});
const freeButton=document.querySelector('#free');
const hint=document.querySelector('.hint');
const playButton=document.querySelector('#play');
if(mapOnly){
 document.body.dataset.mapOnly='true';
 playButton.hidden=true;
 document.querySelector('#controls-open').hidden=true;
 document.querySelector('#camera-open').hidden=true;
 document.querySelector('#freeplay-tools').hidden=true;
}
document.querySelector('#reference-view').addEventListener('click',referenceView);
playButton.addEventListener('click',()=>{
 if(!play)return;play.setActive(!play.active);free=false;keys.clear();controls.enabled=!play.active;
 freeButton.disabled=play.active;freeButton.textContent='Move inside';playButton.textContent=play.active?'Stop driving':'Drive Fennec';
 hint.textContent=play.active?'Your Rocket League bindings · Controls to remap · Camera for camera settings':'Drag to orbit · Scroll to zoom · Right-drag to pan';
 if(!play.active){camera.up.set(0,1,0);camera.fov=42;camera.updateProjectionMatrix();reset();}
});
function updateLook(){camera.quaternion.setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));}
freeButton.addEventListener('click',()=>{
 free=!free;controls.enabled=!free;freeButton.textContent=free?'Orbit view':'Move inside';
 keys.clear();dragging=false;
 if(free){camera.position.set(0,2.2,30);yaw=0;pitch=0;updateLook();hint.textContent='Drag to look · WASD move · Q/E down/up · Shift faster';}
 else {hint.textContent='Drag to orbit · Scroll to zoom · Right-drag to pan';reset();}
});
canvas.addEventListener('pointerdown',e=>{if(free){dragging=true;canvas.setPointerCapture(e.pointerId);canvas.focus();}});
canvas.addEventListener('pointerup',()=>dragging=false);
canvas.addEventListener('pointercancel',()=>dragging=false);
canvas.addEventListener('pointermove',e=>{if(free&&dragging){yaw-=e.movementX*.004;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.004,-1.5,1.5);updateLook();}});
window.addEventListener('keydown',e=>{if(free&&['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){keys.add(e.code);e.preventDefault();}});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();dragging=false});
const clock=new THREE.Clock();
const frameMeter=createFrameMeter(renderer,canvas);
const renderScheduler=createRenderScheduler(renderer,()=>{
 frameMeter.begin();
 const dt=Math.min(clock.getDelta(),.05);
 gameMenu.update();
 if(!sceneReady)return false;
 updateNetTime(clock.elapsedTime);
 updateDetailTime(clock.elapsedTime);
 if(play?.active){if(!benchmarkRunning)play.update(dt);}
 else if(free){
  const move=new THREE.Vector3(Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),0,Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp')));
  move.applyAxisAngle(new THREE.Vector3(0,1,0),yaw);move.y=Number(keys.has('KeyE'))-Number(keys.has('KeyQ'));
  if(move.lengthSq())camera.position.addScaledVector(move.normalize(),dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?25:9));
  camera.position.y=Math.max(.5,camera.position.y);
 }else if(play?.updatePreview&&!referenceMode)play.updatePreview(dt);else controls.update();
 // Simulate at the normal browser cadence; cap rendering only.
 const frameNow=performance.now();
 if(fpsCap){const interval=1000/fpsCap,elapsed=frameNow-lastFrame;if(elapsed<interval)return;lastFrame=frameNow-(elapsed%interval);}else lastFrame=frameNow;
 frameMeter.beforeRender();
 parkToneMapper.render(scene,camera);
 frameMeter.end(fpsCap,renderScheduler.stats);
 return true;
},loadFailed);
document.querySelector('#render-scheduling').addEventListener('change',e=>renderScheduler.setMode(e.target.value));
setupPerformanceSettings(renderScheduler,canvas);
renderScheduler.setMode('display');
renderScheduler.start();

async function loadParkReflection(){
 const faces=['px','nx','py','ny','pz','nz'];
 const texture=await new THREE.CubeTextureLoader().loadAsync(
  faces.map(face=>`./assets/original/grass-reflection/${face}.png`)
 );
 // These faces preserve the original render target's OpenGL row order.
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.generateMipmaps=false;
 texture.minFilter=THREE.LinearFilter;
 return texture;
}

async function initialize(){
 progress('Loading Beckwith Park…');
 const liveCapture=params.has('liveGrassCapture');
 const reflectionReady=liveCapture?null:loadParkReflection().catch(error=>{
  console.warn('Unable to load precomputed field reflections:',error);
  return null;
 });
 const fieldReady=originalGround().then(field=>{ground=field;scene.add(field);});
 const arenaReady=addArena(scene);
 const sceneryReady=addScenery(scene,camera);
 const daylightReady=addOriginalDaylight(scene,renderer);
 let gameplayReady=false;
 const playReady=(mapOnly?Promise.resolve(null):createPlay(scene,camera,canvas)).then(p=>{
  play=p;
  gameplayReady=true;
  if(!p)return;
  p.setActive(false);
  gameMenu.bind(p);
  playButton.disabled=false;
  playButton.textContent='Drive Fennec';
 });
 let preloadedLODs=null;
 loadGeometryLODs().then(cache=>{preloadedLODs=cache;});
 const mapReady=Promise.all([fieldReady,arenaReady,sceneryReady,daylightReady]).then(async()=>{
  progress('Loading arena textures…');
  await (await sourceAssets()).whenTexturesReady();
  if(!liveCapture){
   reflectionReady.then(texture=>{
    if(!texture)return;
    ground.userData.setReflectionTexture(texture);
    setDetailReflection(texture);
    canvas.dataset.grassCapture='precomputed';
   });
  }else{
   progress('Rendering live field reflections…');
   const {createGrassCapture}=await import('./grass-capture.js');
   const capture=await createGrassCapture(renderer);
   await capture.capture(scene,ground);
   ground.userData.setReflectionTexture(capture.texture);
   setDetailReflection(capture.texture);
   canvas.dataset.grassCapture=capture.fidelity.status;
  }
  if(!gameplayReady)progress('Loading cars and physics…');
 });
 await Promise.all([mapReady,playReady]);
 controls.enabled=mapOnly;
 if(referenceMode)referenceView();
 if(!params.has('baselineUniforms'))optimizeSceneUniforms(scene);
 document.querySelector('.eyebrow').textContent='DAY · ORIGINAL ASSETS';
 canvas.dataset.source='Park_P.upk: Grass_Base + recovered original field DXBC';
 canvas.dataset.fieldShader=ground.userData.fieldShaderQuality;
 canvas.dataset.triangles=String(ground.geometry.attributes.position.count/3);
 canvas.dataset.sourceInstances=String(scene.children.reduce((sum,node)=>sum+(node.userData.sourceInstanceCount??0),0));

 const qualityReady=createQualityPresets(scene,ground,canvas,{preloadedLODs,onTextureQuality:quality=>{
  const shadows=quality!=='low';
  if(shadows&&!renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
  renderer.shadowMap.enabled=shadows;
 }});
 // Apply the chosen preset before the first draw, including its shadow policy.
 renderer.shadowMap.enabled=canvas.dataset.quality!=='low';
 renderer.shadowMap.needsUpdate=renderer.shadowMap.enabled;
 canvas.dataset.loadState='ready';
 status.hidden=true;
 sceneReady=true;
 renderScheduler.setMode(performanceSettings.mode);
 gameMenu.ready();
 if(!mapOnly&&(params.has('effectsChecks')||params.has('cameraChecks')))playButton.click();

 const quality=await qualityReady;
 if(benchmarkMode){
  const {benchmarkPresets}=await import('./benchmark-presets.js');
  benchmarkRunning=true;
  try{await benchmarkPresets(quality,canvas);}
  finally{
   benchmarkRunning=false;
   viewport.style.width='';viewport.style.height='';viewport.style.flex='';viewport.style.minHeight='';resize();
  }
 }
}
initialize().catch(loadFailed);
