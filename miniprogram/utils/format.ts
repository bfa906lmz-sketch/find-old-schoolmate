import { AnchorType, ClassStatus, SchoolType, UserRole, VerifyStatus } from '../types/domain';

export function schoolTypeLabel(type: SchoolType): string {
  return {
    primary: '小学',
    middle: '初中',
    high: '高中',
    other: '其他',
  }[type];
}

export function verifyStatusLabel(status: VerifyStatus): string {
  return {
    verified: '已校验',
    pending_review: '待复核',
  }[status];
}

export function classStatusLabel(status: ClassStatus): string {
  return {
    pending_activation: '待激活',
    active: '已激活',
  }[status];
}

export function anchorLabel(anchorType: AnchorType, anchorYear: number, classNumber: number): string {
  return `${anchorYear} 年${anchorType === 'enrollment' ? '入学' : '毕业'} ${classNumber} 班`;
}

export function roleLabel(role: UserRole): string {
  return {
    guest: '游客',
    applicant: '申请者',
    member: '已认证成员',
    founder: '创始人',
    reviewer: '审核人',
  }[role];
}

export function dateLabel(raw: string): string {
  return raw.replace('T', ' ').replace('.000Z', '');
}
