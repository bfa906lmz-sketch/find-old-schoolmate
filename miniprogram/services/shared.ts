import { unwrapApiResult } from '../helpers/api';
import { getServiceAdapter } from './adapters/index';
import { ServiceAdapter } from './adapters/base';

export async function runServiceCall<T>(handler: (adapter: ServiceAdapter) => Promise<any>): Promise<T> {
  const result = await handler(getServiceAdapter());
  return unwrapApiResult(result);
}
