import { ContactSubmitRequest } from '../types/api';
import { runServiceCall } from './shared';

export const contactService = {
  list() {
    return runServiceCall((adapter) => adapter.contact.list());
  },
  submit(payload: ContactSubmitRequest) {
    return runServiceCall((adapter) => adapter.contact.submit(payload));
  },
};
