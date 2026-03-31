import { CrossClassScope, SchoolType, UserRole } from '../types/domain';

export const roleOptions: Array<{ label: string; value: UserRole; desc: string }> = [
  { label: '游客', value: 'guest', desc: '只看公开线索' },
  { label: '申请者', value: 'applicant', desc: '可提交入班材料' },
  { label: '已认证成员', value: 'member', desc: '可看班内页和跨班找人' },
  { label: '创始人', value: 'founder', desc: '负责激活班级' },
  { label: '审核人', value: 'reviewer', desc: '处理入班审核和治理' },
];

export const schoolTypeOptions: Array<{ label: string; value: SchoolType }> = [
  { label: '小学', value: 'primary' },
  { label: '初中', value: 'middle' },
  { label: '高中', value: 'high' },
  { label: '其他', value: 'other' },
];

export const anchorTypeOptions = [
  { label: '入学', value: 'enrollment' },
  { label: '毕业', value: 'graduation' },
];

export const crossClassScopeOptions: Array<{ label: string; value: CrossClassScope; desc: string }> = [
  { label: '关闭', value: 'closed', desc: '不接收跨班申请' },
  { label: '同校其他班', value: 'same_school', desc: '限制在同校范围' },
  { label: '同地区', value: 'same_region', desc: '开放给同地区认证成员' },
  { label: '相近年份', value: 'nearby_years', desc: '开放给相近届别' },
  { label: '全部认证成员', value: 'all_verified', desc: '最宽松，仍受频控限制' },
];

export const reviewAvailabilityOptions = [
  { label: '开启审核职责', value: true },
  { label: '临时关闭 14 天', value: false },
];
