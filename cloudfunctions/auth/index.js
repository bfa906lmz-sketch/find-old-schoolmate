'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'auth';
const COLLECTIONS = {
  users: 'users',
  memberships: 'memberships',
  classGroups: 'classGroups',
  notifications: 'notifications',
};

const ALLOWED_CROSS_CLASS_SCOPES = new Set(['closed', 'same_school', 'same_region', 'nearby_years', 'all_verified']);
const ALLOWED_USER_ROLES = new Set(['guest', 'applicant', 'member', 'founder', 'reviewer']);

function makeMeta(todo = []) {
  return {
    requestId: `${FUNCTION_NAME}-${Date.now()}`,
    source: 'cloud',
    todo,
  };
}

function ok(data, todo = []) {
  return {
    success: true,
    data,
    meta: makeMeta(todo),
  };
}

function fail(message, code = 'BAD_REQUEST', details = {}) {
  return {
    success: false,
    data: null,
    error: {
      code,
      message,
      details,
    },
    meta: makeMeta(),
  };
}

function nowIso() {
  return new Date().toISOString();
}

function getDb() {
  if (!cloud) {
    throw new Error('wx-server-sdk not available');
  }
  return cloud.database();
}

function getOpenId() {
  if (!cloud) {
    return '';
  }
  const context = cloud.getWXContext();
  return context.OPENID || '';
}

function defaultPrivacy() {
  return {
    showAvatar: true,
    showContact: false,
    crossClassScope: 'closed',
    reviewerAvailable: false,
  };
}

function sanitizeString(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

function sanitizePhone(value) {
  return String(value || '').replace(/\D+/g, '');
}

function maskPhone(value) {
  const phone = sanitizePhone(value);
  if (phone.length < 7) {
    return '';
  }
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

function normalizePrivacy(partial = {}) {
  const next = {};

  if (Object.prototype.hasOwnProperty.call(partial, 'showAvatar')) {
    next.showAvatar = !!partial.showAvatar;
  }
  if (Object.prototype.hasOwnProperty.call(partial, 'showContact')) {
    next.showContact = !!partial.showContact;
  }
  if (Object.prototype.hasOwnProperty.call(partial, 'reviewerAvailable')) {
    next.reviewerAvailable = !!partial.reviewerAvailable;
  }
  if (Object.prototype.hasOwnProperty.call(partial, 'crossClassScope')) {
    const scope = String(partial.crossClassScope || '').trim();
    if (ALLOWED_CROSS_CLASS_SCOPES.has(scope)) {
      next.crossClassScope = scope;
    }
  }

  return next;
}

async function safeAddNotification(db, data) {
  try {
    await db.collection(COLLECTIONS.notifications).add({ data });
  } catch (error) {
    console.warn('auth notification skipped', error);
  }
}

function buildSession(user) {
  if (!user) {
    return {
      loginStatus: 'anonymous',
      profileStatus: 'missing',
      wechatBound: false,
      phoneBound: false,
      initialized: false,
      lastLoginAt: '',
    };
  }

  let loginStatus = 'anonymous';
  if (user.wechatBound && !user.phoneBound) {
    loginStatus = 'wechat_logged_in';
  } else if (user.wechatBound && user.phoneBound && !user.profileInitialized) {
    loginStatus = 'phone_bound';
  } else if (user.wechatBound && user.phoneBound && user.profileInitialized) {
    loginStatus = 'profile_ready';
  }

  let profileStatus = 'missing';
  if (user.wechatBound && !user.profileInitialized) {
    profileStatus = 'initializing';
  }
  if (user.profileInitialized) {
    profileStatus = 'ready';
  }

  return {
    loginStatus,
    profileStatus,
    wechatBound: !!user.wechatBound,
    phoneBound: !!user.phoneBound,
    initialized: !!user.profileInitialized,
    lastLoginAt: user.lastLoginAt || '',
  };
}

function mapUser(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    realName: doc.realName || '微信用户',
    nickname: doc.nickname || '微信用户',
    avatar: doc.avatar || '',
    wechatBound: !!doc.wechatBound,
    phoneBound: !!doc.phoneBound,
    profileInitialized: !!doc.profileInitialized,
    intro: doc.intro || '待完善档案',
    lastActiveAt: doc.lastActiveAt || '',
    classIds: Array.isArray(doc.classIds) ? doc.classIds : [],
    privacy: {
      ...defaultPrivacy(),
      ...(doc.privacy || {}),
    },
  };
}

function uniq(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function isVerifiedMemberRole(role) {
  return ['member', 'founder', 'reviewer'].includes(role);
}

function canUseCrossClass(actingRole, session) {
  return isVerifiedMemberRole(actingRole) && session.profileStatus === 'ready';
}

function canReview(params) {
  const actingRole = params.actingRole;
  const reviewerAvailable = !!params.reviewerAvailable;
  const session = params.session;
  const classStatus = params.classStatus;
  const roleAllowed = ['founder', 'reviewer'].includes(actingRole);
  const classAllowed = !classStatus || classStatus === 'active';
  return roleAllowed && reviewerAvailable && session.profileStatus === 'ready' && classAllowed;
}

function canManageGovernance(actingRole, session) {
  return ['founder', 'reviewer'].includes(actingRole) && session.profileStatus === 'ready';
}

function normalizeActingRole(actingRole, actualRoles) {
  const role = String(actingRole || '').trim();
  if (ALLOWED_USER_ROLES.has(role)) {
    return role;
  }
  if (actualRoles.includes('member')) {
    return 'member';
  }
  return actualRoles[0] || 'guest';
}

async function loadVerifiedMemberships(db, userId) {
  if (!userId) {
    return [];
  }
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({
      userId,
      verifiedStatus: 'verified',
    })
    .limit(100)
    .get();
  return result.data || [];
}

async function loadActiveClassIds(db, userId) {
  const memberships = await loadVerifiedMemberships(db, userId);
  if (!memberships.length) {
    return [];
  }
  const classIds = uniq(memberships.map((item) => item.classId).filter(Boolean));
  const classGroups = await Promise.all(classIds.map((classId) => loadClassGroup(db, classId)));
  return classGroups.filter((item) => item && item.status === 'active').map((item) => item._id);
}

async function ensureUserDocByOpenId(db, openid) {
  if (!openid) {
    return undefined;
  }

  const currentTime = nowIso();

  try {
    const result = await db.collection(COLLECTIONS.users).doc(openid).get();
    const existing = result.data || {};
    const classIds = await loadActiveClassIds(db, openid);
    const next = {
      openid,
      status: existing.status || 'active',
      realName: existing.realName || '微信用户',
      nickname: existing.nickname || '微信用户',
      avatar: existing.avatar || '',
      intro: existing.intro || '待完善档案',
      wechatBound: existing.wechatBound !== false,
      phoneBound: !!existing.phoneBound,
      phoneMasked: existing.phoneMasked || '',
      phoneTestValue: existing.phoneTestValue || '',
      profileInitialized: !!existing.profileInitialized,
      privacy: {
        ...defaultPrivacy(),
        ...(existing.privacy || {}),
      },
      classIds,
      lastLoginAt: existing.lastLoginAt || currentTime,
      lastActiveAt: currentTime,
      createdAt: existing.createdAt || currentTime,
      updatedAt: currentTime,
    };
    await db.collection(COLLECTIONS.users).doc(openid).update({ data: next });
    return {
      _id: openid,
      ...next,
    };
  } catch (error) {
    const created = {
      openid,
      status: 'active',
      realName: '微信用户',
      nickname: '微信用户',
      avatar: '',
      intro: '待完善档案',
      wechatBound: true,
      phoneBound: false,
      phoneMasked: '',
      phoneTestValue: '',
      profileInitialized: false,
      privacy: defaultPrivacy(),
      classIds: [],
      lastLoginAt: currentTime,
      lastActiveAt: currentTime,
      createdAt: currentTime,
      updatedAt: currentTime,
    };
    await db.collection(COLLECTIONS.users).doc(openid).set({ data: created });
    return {
      _id: openid,
      ...created,
    };
  }
}

async function loadClassGroup(db, classId) {
  if (!classId) {
    return undefined;
  }
  try {
    const result = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
    return {
      _id: classId,
      ...(result.data || {}),
    };
  } catch (error) {
    return undefined;
  }
}

async function handleGetSession() {
  const openid = getOpenId();
  if (!openid) {
    return ok(buildSession(undefined));
  }
  const db = getDb();
  const user = await ensureUserDocByOpenId(db, openid);
  return ok(buildSession(user));
}

async function handleLoginWithWechat() {
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少微信身份，无法完成登录', 'UNAUTHORIZED');
  }
  const db = getDb();
  const user = await ensureUserDocByOpenId(db, openid);
  const currentTime = nowIso();
  const next = {
    wechatBound: true,
    lastLoginAt: currentTime,
    lastActiveAt: currentTime,
    updatedAt: currentTime,
  };
  await db.collection(COLLECTIONS.users).doc(openid).update({ data: next });
  await safeAddNotification(db, {
    toUserId: openid,
    title: '微信登录已完成',
    content: '当前账号已完成微信登录，可继续初始化档案或进入后续主链路。',
    category: 'system',
    read: false,
    createdAt: currentTime,
  });
  return ok(
    buildSession({
      ...user,
      ...next,
    }),
  );
}

async function handleBindPhoneNumber(event) {
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少微信身份，无法绑定手机号', 'UNAUTHORIZED');
  }
  const phone = sanitizePhone(event.phoneNumber);
  if (!phone) {
    return fail('请提供手机号（当前为测试态绑定）', 'BAD_REQUEST');
  }

  const db = getDb();
  const user = await ensureUserDocByOpenId(db, openid);
  const currentTime = nowIso();
  const next = {
    phoneBound: true,
    phoneMasked: maskPhone(phone),
    phoneTestValue: phone,
    lastActiveAt: currentTime,
    updatedAt: currentTime,
  };
  await db.collection(COLLECTIONS.users).doc(openid).update({ data: next });
  await safeAddNotification(db, {
    toUserId: openid,
    title: '手机号测试绑定已完成',
    content: `当前为测试态绑定，已记录尾号 ${maskPhone(phone)}。`,
    category: 'system',
    read: false,
    createdAt: currentTime,
  });
  return ok(
    buildSession({
      ...user,
      ...next,
    }),
    ['Phone binding is currently in test mode; replace client-passed phoneNumber with trusted WeChat phone capability later.'],
  );
}

async function handleInitializeProfile(event) {
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少微信身份，无法初始化档案', 'UNAUTHORIZED');
  }

  const db = getDb();
  const user = await ensureUserDocByOpenId(db, openid);
  if (!user.phoneBound) {
    return fail('请先完成手机号绑定，再初始化档案', 'BAD_REQUEST');
  }
  const currentTime = nowIso();
  const next = {
    realName: sanitizeString(event.realName, user.realName || '微信用户'),
    nickname: sanitizeString(event.nickname, user.nickname || '微信用户'),
    avatar: sanitizeString(event.avatar, user.avatar || ''),
    intro: sanitizeString(event.intro, user.intro || '待完善档案'),
    profileInitialized: true,
    lastActiveAt: currentTime,
    updatedAt: currentTime,
  };
  await db.collection(COLLECTIONS.users).doc(openid).update({ data: next });
  await safeAddNotification(db, {
    toUserId: openid,
    title: '档案初始化已完成',
    content: '你的基础档案已可用于后续班级创建、入班申请与身份判断。',
    category: 'system',
    read: false,
    createdAt: currentTime,
  });

  const updatedUser = {
    ...user,
    ...next,
  };

  return ok({
    user: mapUser(updatedUser),
    session: buildSession(updatedUser),
  });
}

async function handleUpdatePrivacySettings(event) {
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少微信身份，无法更新隐私设置', 'UNAUTHORIZED');
  }

  const db = getDb();
  const user = await ensureUserDocByOpenId(db, openid);
  const partial = normalizePrivacy(event.partial || {});
  const nextPrivacy = {
    ...defaultPrivacy(),
    ...(user.privacy || {}),
    ...partial,
  };
  const currentTime = nowIso();
  await db.collection(COLLECTIONS.users).doc(openid).update({
    data: {
      privacy: nextPrivacy,
      lastActiveAt: currentTime,
      updatedAt: currentTime,
    },
  });

  return ok(
    mapUser({
      ...user,
      privacy: nextPrivacy,
      lastActiveAt: currentTime,
      updatedAt: currentTime,
    }),
  );
}

async function handleGetCurrentIdentity(event) {
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少微信身份，无法读取当前身份', 'UNAUTHORIZED');
  }

  const db = getDb();
  const user = await ensureUserDocByOpenId(db, openid);
  const session = buildSession(user);
  const selectedClassId = sanitizeString(event.selectedClassId);
  const memberships = await loadVerifiedMemberships(db, openid);
  const classMembership = memberships.find((item) => item.classId === selectedClassId);
  const classGroup = await loadClassGroup(db, selectedClassId);

  const isActiveClass = classGroup && classGroup.status === 'active';
  const actualRoles = [];
  if (isActiveClass && classMembership) {
    actualRoles.push('member');
  }
  if (isActiveClass && classGroup && Array.isArray(classGroup.founderIds) && classGroup.founderIds.includes(openid)) {
    actualRoles.push('founder');
  }
  if (isActiveClass && classGroup && Array.isArray(classGroup.reviewerIds) && classGroup.reviewerIds.includes(openid)) {
    actualRoles.push('reviewer');
  }
  if (!actualRoles.length && String(event.actingRole || '') === 'applicant') {
    actualRoles.push('applicant');
  }
  if (!actualRoles.length) {
    actualRoles.push('guest');
  }

  const uniqueRoles = uniq(actualRoles);
  const actingRole = normalizeActingRole(event.actingRole, uniqueRoles);

  const hasVerifiedMembership = !!classMembership;
  const isClassMember = !!isActiveClass && hasVerifiedMembership;

  return ok({
    userId: openid,
    classId: selectedClassId,
    actingRole,
    actualRoles: uniqueRoles,
    isClassMember,
    isFounder: !!isActiveClass && uniqueRoles.includes('founder'),
    isReviewer: !!isActiveClass && uniqueRoles.includes('reviewer'),
    classIsActive: !!isActiveClass,
    hasVerifiedMembership,
    canUseCrossClass: canUseCrossClass(actingRole, session),
    canReview: canReview({
      actingRole,
      reviewerAvailable: user.privacy && user.privacy.reviewerAvailable,
      session,
      classStatus: classGroup && classGroup.status,
    }),
    canManageGovernance: canManageGovernance(actingRole, session),
    phoneBound: !!user.phoneBound,
    profileReady: session.profileStatus === 'ready',
  });
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'getSession';

    if (action === 'getSession') {
      return await handleGetSession(event);
    }
    if (action === 'loginWithWechat') {
      return await handleLoginWithWechat(event);
    }
    if (action === 'bindPhoneNumber') {
      return await handleBindPhoneNumber(event);
    }
    if (action === 'initializeProfile') {
      return await handleInitializeProfile(event);
    }
    if (action === 'updatePrivacySettings') {
      return await handleUpdatePrivacySettings(event);
    }
    if (action === 'getCurrentIdentity') {
      return await handleGetCurrentIdentity(event);
    }

    return fail('不支持的 auth action', 'BAD_REQUEST', {
      action,
      supportedActions: [
        'getSession',
        'loginWithWechat',
        'bindPhoneNumber',
        'initializeProfile',
        'updatePrivacySettings',
        'getCurrentIdentity',
      ],
    });
  } catch (error) {
    return fail('auth 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
