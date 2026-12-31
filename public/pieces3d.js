// Orthographic projection keeps the board aligned with the accessible HTML
// grid and SVG annotations. Render only on position, selection or size changes.
import * as T from './three.module.min.js';

const slope = 36 * Math.PI / 180;
const height = 8 * Math.cos(slope);
const phong = (color, specular=0x494944, shininess=38) => new T.MeshPhongMaterial({color,specular,shininess});
const ebony = phong(0x262c36,0x737c8b,32);
const ivory = phong(0xfff3d8,0xaaa18b,44);
const brass = phong(0xcb9550,0xffdf98,62);
const inset = phong(0x372e24);
const box = (w,h,d) => new T.BoxGeometry(w,h,d);
const ball = r => new T.SphereGeometry(r,32,20);

function add(parent, geometry, material, x=0,y=0,z=0) {
  const mesh = new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function lathe(parent, mat, profile) {
  const points = profile.map(([r,y]) => new T.Vector2(r,y));
  return add(parent,new T.LatheGeometry(points,48),mat);
}

function horse(group, mat) {
  const s = new T.Shape();
  s.moveTo(-.22,.25);
  s.bezierCurveTo(-.2,.45,.12,.54,.045,.76);
  s.lineTo(-.24,.57); s.lineTo(-.36,.61); s.lineTo(-.38,.7);
  s.lineTo(-.16,1.01); s.lineTo(-.17,1.16); s.lineTo(-.06,1.09);
  s.lineTo(.045,1.16); s.lineTo(.055,1.055);
  s.bezierCurveTo(.29,.98,.32,.53,.25,.25);
  s.closePath();
  const body = add(group,new T.ExtrudeGeometry(s,{depth:.18,bevelSize:.029,bevelThickness:.035,bevelSegments:4}),mat,0,0,-.09);
  body.castShadow = true;
  for (const side of [-1,1]) {
    add(group,ball(.035),mat === ebony ? brass : inset,-.132,.928,side*.126);
    add(group,ball(.017),inset,-.315,.693,side*.125);
  }
  for (let i=0;i<7;i++) {
    const t=i/6;
    const ridge=add(group,box(.091,.055,.265),mat,.10+.188*Math.sin(t*1.6),1.03-t*.55,0);
    ridge.rotation.z = .72-t*.65;
  }
  group.rotation.y = -.35;
}

function model(type,mat) {
  const group = new T.Group();
  const pawn = type === 'p';
  const base = new T.Group();
  group.add(base);
  lathe(base,mat,[[0,0],[.32,0],[.351,.026],[.354,.065],[.34,.09],[.305,.107],[.31,.13],[.32,.145],[.304,.17],[.245,.205],[.232,.22],[.244,.24],[.23,.261],[0,.262]]);
  lathe(base,brass,[[.345,.084],[.345,.102],[.318,.111]]);
  if (type === 'n') horse(group,mat);
  else if (type === 'r') {
    lathe(group,mat,[[.233,.25],[.204,.29],[.19,.59],[.262,.67],[.29,.686],[.29,.72],[.272,.737],[.27,.82],[0,.82]]);
    for (let i=0;i<6;i++) {
      const a=i*Math.PI/3;
      add(group,box(.175,.149,.109),mat,.221*Math.sin(a),.883,.221*Math.cos(a)).rotation.y=a;
    }
    add(group,new T.CylinderGeometry(.16,.16,.014,32),inset,0,.824);
  } else {
    const h = {p:.49,b:.72,k:.82,q:.78}[type];
    lathe(group,mat,[[.224,.25],[.195,.284],[.158,.34],[.115,h-.08],[.113,h-.04],[.155,h],[.216,h+.021],[.226,h+.049],[.20,h+.074],[.145,h+.082],[0,h+.083]]);
    if (pawn) add(group,ball(.209),mat,0,h+.24);
    if (type === 'b') {
      lathe(group,mat,[[.109,h+.08],[.17,h+.125],[.189,h+.19],[.179,h+.25],[.145,h+.32],[.042,h+.45],[0,h+.45]]);
      add(group,ball(.065),mat,0,h+.48);
      const slash=add(group,box(.033,.261,.04),mat===ivory ? inset : brass,.039,h+.314,.133);
      slash.rotation.order='ZXY';
      slash.rotation.z=-.52; slash.rotation.x=-.46;
    }
    if (type === 'q') {
      lathe(group,mat,[[.13,h+.08],[.15,h+.14],[.242,h+.255],[.244,h+.294],[.176,h+.305],[0,h+.31]]);
      for (let i=0;i<8;i++) {
        const angle = i*Math.PI/4;
        const x=Math.sin(angle),z=Math.cos(angle);
        const tip=add(group,new T.ConeGeometry(.086,.201,12),mat,x*.21,h+.34,z*.21);
        tip.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), new T.Vector3(x*.48,1,z*.48).normalize());
        add(group,ball(.041),brass,.252*x,h+.433,.252*z);
      }
      add(group,ball(.103),mat,0,h+.341);
    }
    if (type === 'k') {
      lathe(group,mat,[[.114,h+.08],[.138,h+.13],[.235,h+.207],[.24,h+.243],[.215,h+.269],[.14,h+.288],[.105,h+.315],[0,h+.315]]);
      add(group,box(.084,.326,.088),mat,0,h+.465);
      add(group,box(.286,.084,.088),mat,0,h+.505);
      add(group,box(.056,.056,.019),brass,0,h+.505,.048);
    }
  }
  if (pawn) group.scale.set(.82,.84,.82);
  return group;
}

export function createTable(canvas,onFail) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  // The canvas extends 5% beyond every edge to include the rim and crowns.
  const cam = new T.OrthographicCamera(-4.4,4.4,height*.55,-height*.55,.1,50);
  cam.position.set(0,16*Math.cos(slope),16*Math.sin(slope));
  cam.lookAt(0,0,0);
  scene.add(new T.HemisphereLight(0xfffbef,0x958d85,1.45));
  const sun = new T.DirectionalLight(0xfff4df,2.05);
  sun.position.set(-4,10,3);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:1,far:22});
  sun.shadow.normalBias=.014;
  sun.shadow.bias=-.00025;
  scene.add(sun);
  const rim=new T.DirectionalLight(0xd1e0ff,1.33);
  rim.position.set(3,4,-7);
  scene.add(rim);
  const wood=phong(0x44392b,0x68605a);
  add(scene,box(8.34,.20,8.34),wood,0,-.18);
  add(scene,box(8.345,.027,8.345),brass,0,-.124);
  add(scene,box(8.36,.088,8.36),wood,0,-.066);
  add(scene,box(8.07,.012,8.07),brass,0,-.02);
  const tiles = [phong(0xd9d9bb,0x141912),phong(0x567b66,0x141912)];
  const slab=box(.998,.024,.998);
  for(let i=0;i<64;i++) {
    const row=Math.floor(i/8), col=i%8;
    const cell = add(scene,slab,tiles[(col+row)%2],col-3.5,-.012,row-3.5);
    cell.castShadow=false;
  }
  const models = {};
  const occupants = new T.Group();
  scene.add(occupants);
  const render = () => renderer.render(scene,cam);
  function resize() {
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if (!w || !h) return;
    const dpr=Math.min(2,window.devicePixelRatio || 1);
    renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false);
    render();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();onFail();});
  return (map,flip,selected) => {
    occupants.clear();
    for(const [square,piece] of Object.entries(map)) {
      const key = piece.color+piece.type;
      models[key] ??= model(piece.type,piece.color==='w'?ivory:ebony);
      const piece3d=models[key].clone();
      const direction=flip?-1:1;
      piece3d.position.set(direction*(square.charCodeAt(0)-100.5),selected===square?.08:0,direction*(4.5-Number(square[1]))+.185);
      occupants.add(piece3d);
    }
    render();
  };
}
