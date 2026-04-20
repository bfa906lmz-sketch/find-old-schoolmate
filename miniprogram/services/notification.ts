import { runServiceCall } from './shared';
import { NotificationItem } from '../types/domain';

export const notificationService = {
  list() {
    return runServiceCall((adapter) => adapter.notification.list());
  },
  markRead(notificationId: string) {
    return runServiceCall((adapter) => adapter.notification.markRead(notificationId));
  },
  async getById(notificationId: string): Promise<NotificationItem | undefined> {
    const items = await runServiceCall<NotificationItem[]>((adapter) => adapter.notification.list());
    return items.find((item) => item.id === notificationId);
  },
};
