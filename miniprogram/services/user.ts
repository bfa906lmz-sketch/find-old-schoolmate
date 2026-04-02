import { runServiceCall } from './shared';

export const userService = {
  getCurrentUser() {
    return runServiceCall((adapter) => adapter.user.getCurrentUser());
  },
  getById(userId: string) {
    return runServiceCall((adapter) => adapter.user.getById(userId));
  },
  listClassMembers(classId: string) {
    return runServiceCall((adapter) => adapter.user.listClassMembers(classId));
  },
  listMockUsers() {
    return runServiceCall((adapter) => adapter.user.listMockUsers());
  },
};
