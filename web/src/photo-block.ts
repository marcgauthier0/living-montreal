import { Camera, Matrix4, Scene, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MercatorCoordinate, type CustomLayerInterface, type Map } from 'maplibre-gl';
import type { Polygon, MultiPolygon } from 'geojson';

export interface PhotoBlock {
  center: [number, number];
  mask: Polygon | MultiPolygon;
  materials: number;
  layer: CustomLayerInterface;
}

export async function loadPhotoBlock(): Promise<PhotoBlock> {
  const [meta, model] = await Promise.all([
    fetch('/photo/secteur.json').then(r => {if (!r.ok) throw Error('Secteur indisponible'); return r.json();}),
    new GLTFLoader().loadAsync('/photo/ville-marie.glb'),
  ]);
  const origin = MercatorCoordinate.fromLngLat(meta.center);
  const scale = origin.meterInMercatorCoordinateUnits();
  // glTF uses east/up/south. Mercator uses east/south/up.
  const placement = new Matrix4().makeTranslation(origin.x, origin.y, 0)
    .scale(new Vector3(scale, -scale, scale)).multiply(new Matrix4().makeRotationX(Math.PI / 2));
  const camera = new Camera(), scene = new Scene();
  scene.add(model.scene);
  let renderer: WebGLRenderer;
  const layer: CustomLayerInterface = {
    id:'ville-marie-photo', type:'custom', renderingMode:'3d',
    onAdd(map: Map, gl) {
      renderer = new WebGLRenderer({canvas:map.getCanvas(),context:gl as WebGL2RenderingContext});
      renderer.autoClear = false;
    },
    render(_gl, args) {
      camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(placement);
      renderer.resetState();
      renderer.render(scene,camera);
    },
    onRemove() {renderer.dispose();},
  };
  return {...meta, layer};
}
