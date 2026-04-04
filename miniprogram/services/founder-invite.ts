import { runServiceCall } from './shared';

export const founderInviteService = {
  listByClass(classId: string) {
    return runServiceCall((adapter) => adapter.founderInvite.listByClass(classId));
  },
  create(payload: { classId: string; inviteePhone: string; inviteeName?: string; inviteeNote: string }) {
    return runServiceCall((adapter) => adapter.founderInvite.create(payload));
  },
  accept(inviteId: string) {
    return runServiceCall((adapter) => adapter.founderInvite.accept(inviteId));
  },
};
