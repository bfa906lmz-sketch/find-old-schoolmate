import { DataSourceMode } from '../types/domain';

export const DEFAULT_DATA_SOURCE: DataSourceMode = 'cloud';

export const DATA_SOURCE_OPTIONS: Array<{ label: string; value: DataSourceMode; desc: string }> = [
  { label: 'Mock', value: 'mock', desc: '读取本地内存数据，适合页面联调与规则演练。' },
  { label: 'Cloud', value: 'cloud', desc: '优先走云函数占位，未接通的读取能力回退到 mock。' },
];

export const CLOUD_FUNCTIONS = {
  auth: 'auth',
  user: 'user',
  school: 'school',
  schoolVerify: 'schoolVerify',
  classGroup: 'classGroup',
  founderInvite: 'founderInvite',
  joinRequest: 'joinRequest',
  notification: 'notification',
  messageBoard: 'messageBoard',
  governance: 'governance',
  crossClassSearch: 'crossClassSearch',
} as const;

export const CLOUD_ENV_ID = 'cloud1-4g1klwb6b9ed445b';
export const ENABLE_CLOUD_TRACE_USER = true;

export const REQUIRED_P0_CLOUD_COLLECTIONS = ['users', 'schools', 'classGroups', 'memberships', 'joinRequests'] as const;
