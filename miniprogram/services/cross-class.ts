import { runServiceCall } from './shared';

export const crossClassService = {
  search(keyword: string, schoolId: string) {
    return runServiceCall((adapter) => adapter.crossClass.search(keyword, schoolId));
  },
  listReachable() {
    return runServiceCall((adapter) => adapter.crossClass.listReachable());
  },
};
