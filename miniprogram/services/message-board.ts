import { runServiceCall } from './shared';

export const messageBoardService = {
  list(classId: string) {
    return runServiceCall((adapter) => adapter.messageBoard.list(classId));
  },
  create(payload: { classId: string; content: string; type: 'post' | 'announcement' }) {
    return runServiceCall((adapter) => adapter.messageBoard.create(payload));
  },
};
