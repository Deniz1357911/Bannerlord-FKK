// MUN fief operations for the browser and server. Generated paths are cartesian
// SVG paths with even-odd fill and must use the same viewBox as settlements.
import polygonClipping from './vendor/polygon-clipping.mjs';

const EPSILON = 1e-8;
const EDGE_TOLERANCE = 2e-6;
const cache = new Map();

function parsePath(path) {
  if (cache.has(path)) return cache.get(path);
  if (typeof path !== 'string' || path.length > 4_000_000) throw new Error('Geçersiz bölge sınırı.');
  const lex = /[MLHVZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
  if (path.replace(lex, '').replace(/[\s,]/g, '')) throw new Error('Bölge sınırı okunamadı.');
  const tokens = path.match(lex) || [];
  const parts = [];
  let cursor = 0, part, command, x = 0, y = 0;
  function nextNumber() {
    const n = Number(tokens[cursor++]);
    if (!Number.isFinite(n)) throw new Error('Geçersiz harita koordinatı.');
    return n;
  }
  while (cursor < tokens.length) {
    if (/^[MLHVZ]$/.test(tokens[cursor])) command = tokens[cursor++];
    if (command === 'M') {
      x = nextNumber(); y = nextNumber();
      part = { closed: false, points: [[x,y]] };
      parts.push(part); command = 'L';
    } else if (part && command === 'Z') {
      part.closed = true;
      const first = part.points[0], last = part.points.at(-1);
      if (first[0] !== last[0] || first[1] !== last[1]) part.points.push(first);
      part = undefined; command = undefined;
    } else if (part && ['L','H','V'].includes(command)) {
      if (command !== 'V') x = nextNumber();
      if (command !== 'H') y = nextNumber();
      part.points.push([x,y]);
    } else throw new Error('Geçersiz harita yolu.');
  }
  const result = { parts };
  if (cache.size >= 320) cache.delete(cache.keys().next().value);
  cache.set(path, result);
  return result;
}

function bounds(points) {
  const box = [Infinity,Infinity,-Infinity,-Infinity];
  for (const [x,y] of points) {
    box[0]=Math.min(box[0],x); box[1]=Math.min(box[1],y);
    box[2]=Math.max(box[2],x); box[3]=Math.max(box[3],y);
  }
  return box;
}
const inBox = (b,x,y) => x>=b[0]-EPSILON && x<=b[2]+EPSILON && y>=b[1]-EPSILON && y<=b[3]+EPSILON;

function signedArea(ring) {
  let value=0;
  for (let i=1;i<ring.length;i++) {
    const [x,y]=ring[i-1], [u,v]=ring[i];
    value += x*v-u*y;
  }
  return value/2;
}

// -1 boundary, 0 exterior, 1 interior. Handles islands and interior holes.
function ringLocation(ring,x,y) {
  let inside=false;
  for (let i=1;i<ring.length;i++) {
    const [x1,y1]=ring[i-1], [x2,y2]=ring[i], dx=x2-x1, dy=y2-y1;
    if (Math.abs((x-x1)*dy-(y-y1)*dx) <= EDGE_TOLERANCE*Math.max(1,Math.hypot(dx,dy)) &&
        x>=Math.min(x1,x2)-EDGE_TOLERANCE && x<=Math.max(x1,x2)+EDGE_TOLERANCE &&
        y>=Math.min(y1,y2)-EDGE_TOLERANCE && y<=Math.max(y1,y2)+EDGE_TOLERANCE) return -1;
    if ((y1>y)!==(y2>y) && x < x1+(y-y1)*dx/dy) inside=!inside;
  }
  return Number(inside);
}

function ringsOf(path) {
  const entry=parsePath(path);
  entry.rings ||= entry.parts.filter(p=>p.closed && p.points.length>=4)
    .map(({points})=>({points,bounds:bounds(points),area:Math.abs(signedArea(points))}));
  return entry.rings;
}

export function containsPoint(path,x,y,includeBoundary=true) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  let inside=false;
  for (const ring of ringsOf(path)) {
    if (!inBox(ring.bounds,x,y)) continue;
    const place=ringLocation(ring.points,x,y);
    if (place===-1) return includeBoundary;
    if (place===1) inside=!inside;
  }
  return inside;
}

function encloses(outer,inner) {
  const [l,t,r,b]=inner.bounds;
  if (!inBox(outer.bounds,l,t) || !inBox(outer.bounds,r,b)) return false;
  for (let i=1;i<inner.points.length;i++) {
    const p=inner.points[i-1], q=inner.points[i];
    const place=ringLocation(outer.points,(p[0]+q[0])/2,(p[1]+q[1])/2);
    if (place!==-1) return place===1;
  }
  return false;
}

function polygonsOf(path) {
  const entry=parsePath(path);
  if (entry.geometry) return entry.geometry;
  const rings=[...ringsOf(path)].sort((a,b)=>b.area-a.area);
  const geometry=[], nodes=[];
  for (const ring of rings) {
    let parent;
    for (let i=nodes.length-1;i>=0;i--) {
      if (encloses(nodes[i].ring,ring)) { parent=nodes[i]; break; }
    }
    const depth=(parent?.depth??-1)+1;
    const polygon=depth%2===0?[ring.points]:parent.polygon;
    if (depth%2===0) geometry.push(polygon);
    else polygon.push(ring.points);
    nodes.push({ring,depth,polygon});
  }
  entry.geometry=geometry;
  return geometry;
}

function area(geometry) {
  let total=0;
  for (const polygon of geometry) {
    total+=Math.abs(signedArea(polygon[0]));
    for (const hole of polygon.slice(1)) total-=Math.abs(signedArea(hole));
  }
  return total;
}
export const pathArea = path => area(polygonsOf(path));

const fmt = x => String(Math.round(x*1e6)/1e6);
const pair = p => fmt(p[0])+' '+fmt(p[1]);
function linePath(points,closed=false) {
  if (points.length<2) return '';
  let text='M'+pair(points[0]);
  const last=closed?points.length-1:points.length;
  for (let i=1;i<last;i++) {
    const p=points[i], q=points[i-1];
    if (Math.abs(p[0]-q[0])<EPSILON) text+='V'+fmt(p[1]);
    else if (Math.abs(p[1]-q[1])<EPSILON) text+='H'+fmt(p[0]);
    else text+='L'+pair(p);
  }
  return text+(closed?'Z':'');
}

function geometryPath(geometry) {
  return geometry.map(poly=>poly.map(ring=>linePath(ring,true)).join('')).join('');
}

function sitePoint(s) {
  if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.y)) throw new Error('Yerleşimin koordinatları geçersiz.');
  return [s.x,s.y];
}
function halfPlane(newPoint,oldPoint) {
  const dx=newPoint[0]-oldPoint[0], dy=newPoint[1]-oldPoint[1], norm=Math.hypot(dx,dy);
  if (norm<EPSILON) throw new Error('İki yerleşim aynı konumda olamaz.');
  const nx=dx/norm, ny=dy/norm;
  return {nx,ny,c:nx*(newPoint[0]+oldPoint[0])/2+ny*(newPoint[1]+oldPoint[1])/2};
}
const side = (h,p) => h.nx*p[0]+h.ny*p[1]-h.c;
const lerp = (p,q,t) => [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
function clipConvex(points,h) {
  if (!points.length) return [];
  const out=[];
  let p=points.at(-1), before=side(h,p);
  for (const q of points) {
    const after=side(h,q);
    if ((before>=0)!==(after>=0)) out.push(lerp(p,q,before/(before-after)));
    if (after>=0) out.push(q);
    p=q; before=after;
  }
  return out;
}

function intervalsOnLine(geometry,h) {
  const segments=[];
  for (const poly of geometry) for (const ring of poly) {
    for (let i=1;i<ring.length;i++) {
      const p=ring[i-1], q=ring[i];
      if (Math.abs(side(h,p))>1e-6 || Math.abs(side(h,q))>1e-6) continue;
      const pu=-h.ny*p[0]+h.nx*p[1], qu=-h.ny*q[0]+h.nx*q[1];
      segments.push([Math.min(pu,qu),Math.max(pu,qu)]);
    }
  }
  segments.sort((a,b)=>a[0]-b[0]);
  const intervals=[];
  for (const [a,b] of segments) {
    const prev=intervals.at(-1);
    if (prev && a<=prev[1]+EPSILON) prev[1]=Math.max(prev[1],b);
    else intervals.push([a,b]);
  }
  return intervals;
}

function sharedCuts(remaining,created,constraints) {
  let path='';
  for (const h of constraints) {
    const point=u=>[h.nx*h.c-h.ny*u,h.ny*h.c+h.nx*u];
    const left=intervalsOnLine(remaining,h), right=intervalsOnLine(created,h);
    for (const a of left) for (const b of right) {
      const lo=Math.max(a[0],b[0]), hi=Math.min(a[1],b[1]);
      if (hi-lo>EPSILON) path+=linePath([point(lo),point(hi)]);
    }
  }
  return path;
}

/**
 * Subdivide one existing fief. Pass the original fief's town/castle point as
 * oldSite and its bound village points as protectedSites. All args use map x/y.
 * Returned constraints feed splitBorders; all resulting paths support evenodd.
 */
export function splitFief(region,oldSite,newSite,protectedSites=[]) {
  const target=sitePoint(newSite), old=sitePoint(oldSite);
  if (!containsPoint(region.path,...target,false)) throw new Error('Yeni yerleşim bir kara bölgesinin içinde olmalı.');
  if (!containsPoint(region.path,...old)) throw new Error('Mevcut merkezin koordinatını kendi kontrol bölgesi içinde doğrulayın.');
  const constraints=[halfPlane(target,old)];
  for (const site of protectedSites) {
    const p=sitePoint(site);
    if (!containsPoint(region.path,...p)) continue;
    const h=halfPlane(target,p);
    if (!constraints.some(q=>Math.abs(q.nx-h.nx)<EPSILON && Math.abs(q.ny-h.ny)<EPSILON && Math.abs(q.c-h.c)<EPSILON)) constraints.push(h);
  }
  const original=polygonsOf(region.path);
  const box=bounds(original.flatMap(poly=>poly[0]));
  const [l,t,r,b]=[box[0]-1,box[1]-1,box[2]+1,box[3]+1];
  let cell=[[l,t],[r,t],[r,b],[l,b]];
  for (const h of constraints) cell=clipConvex(cell,h);
  if (cell.length<3) throw new Error('Bu konumda yeni bir kontrol bölgesi oluşturulamıyor.');
  const tile=[[...cell,cell[0]]];
  // Keep detached islands and isolated pockets with the existing fief.
  const created=polygonClipping.intersection(original,tile).filter(poly=>
    ringLocation(poly[0],...target)!==0 && poly.slice(1).every(hole=>ringLocation(hole,...target)===0));
  if (!created.length) throw new Error('Yeni yerleşimin kara parçası belirlenemedi.');
  const retained=polygonClipping.difference(original,created);
  if (!created.length || !retained.length) throw new Error('Bölme işlemi iki geçerli kara bölgesi üretmedi.');
  const oldPath=geometryPath(retained), newPath=geometryPath(created);
  const oldArea=pathArea(oldPath), newArea=pathArea(newPath), originalArea=area(original);
  if (oldArea<=1e-6 || newArea<=1e-6 || Math.abs(originalArea-oldArea-newArea)>Math.max(.001,originalArea*1e-7))
    throw new Error('Kontrol bölgesinin toplam alanı doğrulanamadı.');
  if (!containsPoint(newPath,...target) || !containsPoint(oldPath,...old))
    throw new Error('Yeni sınır yerleşim merkezleriyle uyuşmuyor.');
  return {
    retained:{path:oldPath,area:Number(oldArea.toFixed(6))},
    created:{path:newPath,area:Number(newArea.toFixed(6))},
    borderPath:sharedCuts(retained,created,constraints),
    constraints
  };
}

// Partition political frontier line segments by the same convex clipping cell.
function divideSegment(p,q,constraints) {
  let low=0,high=1;
  for (const h of constraints) {
    const a=side(h,p), b=side(h,q), delta=b-a;
    if (Math.abs(delta)<EPSILON) {
      if (a < -EPSILON) return [[p,q,false]];
    } else if (delta>0) low=Math.max(low,-a/delta);
    else high=Math.min(high,-a/delta);
  }
  low=Math.max(0,low); high=Math.min(1,high);
  if (high<=low+EPSILON) return [[p,q,false]];
  const spans=[];
  if (low>EPSILON) spans.push([p,lerp(p,q,low),false]);
  spans.push([lerp(p,q,low),lerp(p,q,high),true]);
  if (high<1-EPSILON) spans.push([lerp(p,q,high),q,false]);
  return spans;
}

export function splitBorders(borders,hostId,newId,split) {
  const output=[], neighbors=new Map();
  function append(a,b,path) {
    if (!path) return;
    const p=a<b?[a,b]:[b,a], key=JSON.stringify(p);
    const item=neighbors.get(key);
    if (item) item.path+=path;
    else neighbors.set(key,{a:p[0],b:p[1],path});
  }
  for (const edge of borders) {
    if (edge.a!==hostId && edge.b!==hostId) { output.push(edge); continue; }
    const other=edge.a===hostId?edge.b:edge.a;
    for (const part of parsePath(edge.path).parts) {
      const points=part.points;
      let next=[], nextId;
      function flush() { if (next.length>1) append(nextId,other,linePath(next)); next=[]; }
      for (let i=1;i<points.length;i++) for (const [p,q,within] of divideSegment(points[i-1],points[i],split.constraints)) {
        const middle=lerp(p,q,.5);
        const id=within && containsPoint(split.created.path,...middle)?newId:hostId;
        if (nextId!==id) { flush(); nextId=id; }
        if (!next.length) next.push(p);
        next.push(q);
      }
      flush();
    }
  }
  append(hostId,newId,split.borderPath);
  return output.concat([...neighbors.values()]);
}
