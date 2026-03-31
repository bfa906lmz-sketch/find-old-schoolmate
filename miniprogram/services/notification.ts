import { runServiceCall } from './shared';

export const notificationService = {
  list() {
    return runServiceCall((adapter) => adapter.notification.list());
  },
};
