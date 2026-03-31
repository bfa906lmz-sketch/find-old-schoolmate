import { appStore } from '../../stores/app-store';
import { ServiceAdapter } from './base';
import { cloudAdapter } from './cloud';
import { mockAdapter } from './mock';

export function getServiceAdapter(): ServiceAdapter {
  return appStore.getState().dataSource === 'cloud' ? cloudAdapter : mockAdapter;
}
