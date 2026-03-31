import { ApiResult } from '../types/api';

export function unwrapApiResult<T>(result: ApiResult<T>, fallbackMessage = '服务调用失败'): T {
  if (!result.success) {
    throw new Error(result.error?.message || fallbackMessage);
  }
  return result.data;
}

export function apiErrorMessage(result: ApiResult<unknown>, fallbackMessage = '服务调用失败'): string {
  return result.error?.message || fallbackMessage;
}
