import { runServiceCall } from './shared';

export const regionService = {
  listByLevel(level: any, parentId?: string) {
    return runServiceCall((adapter) => adapter.region.listByLevel(level, parentId));
  },
  getRegionTrail(regionId: string) {
    return runServiceCall((adapter) => adapter.region.getRegionTrail(regionId));
  },
};
