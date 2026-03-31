import { SchoolVerifyRequest } from '../types/api';
import { runServiceCall } from './shared';

export const schoolService = {
  search(keyword: string, regionId: string) {
    return runServiceCall((adapter) => adapter.school.search(keyword, regionId));
  },
  create(payload: SchoolVerifyRequest) {
    return runServiceCall((adapter) => adapter.school.create(payload));
  },
  getById(id: string) {
    return runServiceCall((adapter) => adapter.school.getById(id));
  },
};
