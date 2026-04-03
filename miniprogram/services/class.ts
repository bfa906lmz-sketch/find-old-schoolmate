import { ClassGroupCreateRequest } from '../types/api';
import { runServiceCall } from './shared';

export const classService = {
  listBySchool(schoolId: string) {
    return runServiceCall((adapter) => adapter.classGroup.listBySchool(schoolId));
  },
  getById(id: string) {
    return runServiceCall((adapter) => adapter.classGroup.getById(id));
  },
  create(payload: ClassGroupCreateRequest) {
    return runServiceCall((adapter) => adapter.classGroup.create(payload));
  },
  activate(classId: string) {
    return runServiceCall((adapter) => adapter.classGroup.activate(classId));
  },
  promoteReviewer(classId: string, userId: string) {
    return runServiceCall((adapter) => adapter.classGroup.promoteReviewer(classId, userId));
  },
};
