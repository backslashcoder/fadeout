// Photo textures (free, see photos/README.md). They fill in while the loading screen is up.
import * as THREE from 'three';
import barkPine from './photos/bark-pine.webp'; import barkPineN from './photos/bark-pine-n.webp'; import barkOak from './photos/bark-oak.webp'; import barkOakN from './photos/bark-oak-n.webp';
import grass from './photos/grass.webp'; import dirt from './photos/dirt.webp'; import dirtN from './photos/dirt-n.webp';
import pine from './photos/pine.webp'; import oak from './photos/oak.webp'; import ash from './photos/ash.webp'; import aspen from './photos/aspen.webp';
const waits = [], L = new THREE.TextureLoader();
const get = (url, colour, wrap = true) => {
  let t; waits.push(new Promise((ok) => { t = L.load(url, ok, undefined, () => { console.warn('texture missing', url); ok(); }); }));
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; return t;
};
export const P = {
  barkPine: get(barkPine, true), barkPineN: get(barkPineN), barkOak: get(barkOak, true), barkOakN: get(barkOakN), grass: get(grass, true), dirt: get(dirt, true), dirtN: get(dirtN),
  pine: get(pine, true, false), oak: get(oak, true, false), ash: get(ash, true, false), aspen: get(aspen, true, false),
};
export const photosReady = Promise.all(waits);
