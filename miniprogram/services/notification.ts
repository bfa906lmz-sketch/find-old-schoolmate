import { runServiceCall } from './shared';

export const notificationService = {
  list() {
    return runServiceCall((adapter) => adapter.notification.list());
  },
  markRead(notificationId: string) {
    return runServiceCall((adapter) => adapter.notification.markRead(notificationId));
  },
};
