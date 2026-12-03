import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toX, toZ } from '../../shared/geo.ts';
import { BOUNDS, type Entity } from '../../shared/model.ts';

type Point = [number, number];
type Building = { points: Point[]; height: number; base: number; name: string; estimated: boolean };
type City = { buildings: Building[]; streets: { points: Point[]; kind: string }[]; parks: Point[][] };
function outline(points: Point[]) {
  return new T.Shape(points.map(([lon, lat]) => new T.Vector2(toX(lon), -toZ(lat))));
}

export class MontrealScene {
  private world = new T.Scene();
  private camera = new T.PerspectiveCamera(38, 1, 1, 7000);
  private renderer = new T.WebGLRenderer({ antialias: true });
  private controls: OrbitControls;
  private markers = new Map<string, T.Mesh>();
  private pin = new T.SphereGeometry(6.5, 14, 10);
  private markerMaterials = {
    bus: new T.MeshBasicMaterial({ color: 0x007da6, depthTest: false }),
    works: new T.MeshBasicMaterial({ color: 0x7550ac, depthTest: false }),
    bike: new T.MeshBasicMaterial({ color: 0xac432b, depthTest: false }),
  };
  private frame = 0;
  private draw = () => {
    if (!this.frame) this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.renderer.render(this.world, this.camera);
    });
  };
  constructor(host: HTMLElement, pick: (id: string) => void) {
    this.world.background = new T.Color(0xe3ebe8);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const canvas = this.renderer.domElement;
    host.append(canvas);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.minDistance = 90;
    this.controls.maxDistance = 2500;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.addEventListener('change', this.draw);
    this.home();
    this.world.add(new T.HemisphereLight(0xffffff, 0xa1afa7, 2.1));
    const sun = new T.DirectionalLight(0xfff3d6, 2.4);
    sun.position.set(-450, 750, 250);
    this.world.add(sun);
    const slab = new T.Mesh(new T.BoxGeometry(toX(BOUNDS.east) - toX(BOUNDS.west), 8, toZ(BOUNDS.south) - toZ(BOUNDS.north)),
      new T.MeshLambertMaterial({ color: 0xa6b6a9 }));
    slab.position.y = -4;
    this.world.add(slab);
    new ResizeObserver(() => {
      this.renderer.setSize(host.clientWidth, host.clientHeight, false);
      this.camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
      this.camera.updateProjectionMatrix();
      this.draw();
    }).observe(host);
    let startX = 0, startY = 0;
    canvas.addEventListener('pointerdown', e => { startX = e.clientX; startY = e.clientY; });
    canvas.addEventListener('pointerup', e => {
      if (e.button || Math.hypot(e.clientX - startX, e.clientY - startY) > 5) return;
      const box = canvas.getBoundingClientRect();
      const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2(2 * (e.clientX - box.left) / box.width - 1, 1 - 2 * (e.clientY - box.top) / box.height), this.camera);
      const hit = ray.intersectObjects([...this.markers.values()])[0];
      if (hit) pick(hit.object.name);
    });
  }
  home() {
    this.controls.target.set(0, 22, 0);
    this.camera.position.set(720, 740, 880);
    this.controls.update();
  }
  zoom(factor: number) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.setLength(T.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance));
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }
  private batch(parts: T.BufferGeometry[], color: number) {
    if (!parts.length) return;
    const geometry = mergeGeometries(parts);
    parts.forEach(p => p.dispose());
    this.world.add(new T.Mesh(geometry, new T.MeshLambertMaterial({ color })));
  }
  async load() {
    const response = await fetch('/ville-marie.json');
    if (!response.ok) throw Error('Géométrie indisponible');
    const city: City = await response.json();
    const low: T.BufferGeometry[] = [], high: T.BufferGeometry[] = [];
    for (const b of city.buildings) {
      const g = new T.ExtrudeGeometry(outline(b.points), { depth: b.height - b.base, bevelEnabled: false });
      g.rotateX(-Math.PI / 2).translate(0, b.base, 0);
      (b.height >= 50 ? high : low).push(g);
    }
    this.batch(low, 0xc2b8a4);
    this.batch(high, 0x92a9aa);
    this.batch(city.parks.map(p => new T.ShapeGeometry(outline(p)).rotateX(-Math.PI / 2).translate(0, 0.15, 0)), 0x63926e);
    const roads: number[] = [];
    for (const street of city.streets) {
      const half = ['primary','secondary','tertiary'].includes(street.kind) ? 5 : ['footway','cycleway'].includes(street.kind) ? 1.1 : 3;
      for (let i = 1; i < street.points.length; i++) {
        const [a,b] = street.points.slice(i-1, i+1);
        const x = toX(a[0]), z = toZ(a[1]), u = toX(b[0]), v = toZ(b[1]);
        const length = Math.hypot(u-x, v-z);
        if (!length) continue;
        const nx = (v-z)*half/length, nz = (x-u)*half/length;
        roads.push(x+nx,0.25,z+nz, u+nx,0.25,v+nz, x-nx,0.25,z-nz, u+nx,0.25,v+nz, u-nx,0.25,v-nz, x-nx,0.25,z-nz);
      }
    }
    const surface = new T.BufferGeometry();
    surface.setAttribute('position', new T.Float32BufferAttribute(roads, 3));
    this.world.add(new T.Mesh(surface, new T.MeshBasicMaterial({ color: 0xe0dacc, side: T.DoubleSide })));
    this.draw();
    return city.buildings.length;
  }
  show(entities: Entity[]) {
    const keep = new Set(entities.map(e => e.id));
    for (const [id, marker] of this.markers) {
      if (!keep.has(id)) { this.world.remove(marker); this.markers.delete(id); }
    }
    for (const e of entities) {
      let pin = this.markers.get(e.id);
      if (!pin) {
        pin = new T.Mesh(this.pin, this.markerMaterials[e.kind === 'bus' ? 'bus' : e.source === 'travaux' ? 'works' : 'bike']);
        pin.name = e.id;
        pin.renderOrder = 10;
        this.world.add(pin);
        this.markers.set(e.id, pin);
      }
      pin.position.set(toX(e.lon), 9, toZ(e.lat));
    }
    this.draw();
  }
}
