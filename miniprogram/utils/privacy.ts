import { CrossClassScope, PrivacySettings } from '../types/domain';

export function maskName(name: string): string {
  if (name.length <= 1) {
    return `${name}_`;
  }
  if (name.length === 2) {
    return `${name[0]}_`;
  }
  return `${name[0]}_${name[name.length - 1]}`;
}

export function scopeLabel(scope: CrossClassScope): string {
  const map: Record<CrossClassScope, string> = {
    closed: '关闭跨班申请',
    same_school: '同校其他班',
    same_region: '同地区认证成员',
    nearby_years: '相近年份认证成员',
    all_verified: '全部认证成员',
  };
  return map[scope];
}

export function contactPreview(phone: string, enabled: boolean): string {
  if (!enabled) {
    return '未公开';
  }
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

export function privacySummary(settings: PrivacySettings): string {
  return [
    settings.showAvatar ? '头像可见' : '头像隐藏',
    settings.showContact ? '联系方式可申请' : '联系方式关闭',
    scopeLabel(settings.crossClassScope),
    settings.reviewerAvailable ? '审核职责开启' : '审核职责暂停',
  ].join(' · ');
}
