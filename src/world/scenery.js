// 2-bosqich: butun bozor sahnasini yig‘adi.

import { buildGround } from './ground.js';
import { buildBuildings } from './buildings.js';
import { buildSkyline } from './skyline.js';

export function buildScenery(w) {
  const ground = buildGround(w);
  buildBuildings(w);
  const sky = buildSkyline(w);

  return {
    animate(t) {
      ground.animate(t);
      if (sky.cloudGroup) sky.cloudGroup.rotation.y = t * 0.0035;
    },
  };
}
