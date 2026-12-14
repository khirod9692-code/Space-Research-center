import { CelestialObject } from '../types/astronomy';

export const SPACE_TEXTURES = {
  earthMap: '/src/assets/images/earth_equirectangular_map_1797215931821.jpg',
  universeSkybox: '/src/assets/images/universe_deepfield_skybox_1797215932572.jpg',
  galaxySpiral: '/src/assets/images/galaxy_spiral_map_1797215932586.jpg',
  crabNebula: '/src/assets/images/supernova_crab_nebula_1797215932974.jpg',
  jupiterMap: '/src/assets/images/jupiter_cloud_map_1797215933113.jpg',
  marsMap: '/src/assets/images/mars_surface_map_1797215934145.jpg',
  blackholeDisk: '/src/assets/images/blackhole_accretion_disk_1797217403694.jpg',
} as const;

export function getPreviewImageForObject(obj: CelestialObject): string | null {
  if (obj.id === 'earth') return SPACE_TEXTURES.earthMap;
  if (obj.category === 'blackhole') return SPACE_TEXTURES.blackholeDisk;
  if (obj.category === 'supernova' || obj.category === 'nebula') return SPACE_TEXTURES.crabNebula;
  if (obj.category === 'galaxy') return SPACE_TEXTURES.galaxySpiral;
  if (obj.category === 'cosmic') return SPACE_TEXTURES.universeSkybox;
  return null;
}
