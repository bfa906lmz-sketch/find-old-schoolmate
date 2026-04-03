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
  auditLogs: 'auditLogs',
};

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

function sanitizePrivacyPatch(partial) {
  const next = {};
  if (typeof partial.showAvatar === 'boolean') {
    next.showAvatar = partial.showAvatar;
  }
  if (typeof partial.showContact === 'boolean') {
    next.showContact = partial.showContact;
  }
  if (typeof partial.reviewerAvailable === 'boolean') {
    next.reviewerAvailable = partial.reviewerAvailable;
  }
  if (['closed', 'same_school', 'same_region', 'nearby_years', 'all_verified'].includes(partial.crossClassScope)) {
    next.crossClassScope = partial.crossClassScope;
  }
  return next;
}

function mapUser(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    realName: doc.realName || '微信用户',
    nickname: doc.nickname || '微信用户',
    avatar: doc.avatar || 'https://dummyimage.com/100x100/d9c5b2/5f4633&text=%E5%BE%AE',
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
  return {
    loginStatus: !user.wechatBound
      ? 'anonymous'
      : !user.phoneBound
        ? 'wechat_logged_in'
        : !user.profileInitialized
          ? 'phone_bound'
          : 'profile_ready',
    profileStatus: user.profileInitialized ? 'ready' : 'missing',
    wechatBound: !!user.wechatBound,
    phoneBound: !!user.phoneBound,
    initialized: !!user.profileInitialized,
    lastLoginAt: user.lastLoginAt || user.lastActiveAt || '',
  };
}

function uniqRoles(roles) {
  return roles.filter((role, index) => roles.indexOf(role) === index);
}

function isProfileReady(session) {
  return session.profileStatus === 'ready';
}

function isVerifiedMemberRole(role) {
  return ['member', 'founder', 'reviewer'].includes(role);
}

async function safeAdd(db, collectionName, data) {
  try {
    await db.collection(collectionName).add({ data });
  } catch (error) {
    console.warn(`${collectionName} add skipped`, error);
  }
}

async function loadClassIds(db, userId) {
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({
      userId,
      verifiedStatus: 'verified',
    })
    .limit(100)
    .get();
  return Array.from(new Set((result.data || []).map((item) => item.classId).filter(Boolean)));
}

async function ensureUserDoc(db, userId, patch = {}) {
  const timestamp = nowIso();
  try {
    const result = await db.collection(COLLECTIONS.users).doc(userId).get();
    const existing = result.data || {};
    const nextData = {
      ...existing,
      ...patch,
      openid: existing.openid || userId,
      status: existing.status || 'active',
      privacy: {
        ...defaultPrivacy(),
        ...(existing.privacy || {}),
        ...(patch.privacy || {}),
      },
      lastActiveAt: patch.lastActiveAt || timestamp,
      lastLoginAt: patch.lastLoginAt || existing.lastLoginAt || timestamp,
      updatedAt: timestamp,
    };
    await db.collection(COLLECTIONS.users).doc(userId).update({ data: nextData });
    return {
      _id: userId,
      ...nextData,
    };
  } catch (error) {
    const created = {
      openid: userId,
      status: 'active',
      realName: '微信用户',
      nickname: '微信用户',
      avatar: 'https://dummyimage.com/100x100/d9c5b2/5f4633&text=%E5%BE%AE',
      wechatBound: true,
      phoneBound: false,
      profileInitialized: false,
      intro: '待完善档案',
      classIds: [],
      privacy: defaultPrivacy(),
      createdAt: timestamp,
      updatedAt: timestamp,
      lastActiveAt: timestamp,
      lastLoginAt: timestamp,
      ...patch,
      privacy: {
        ...defaultPrivacy(),
        ...((patch && patch.privacy) || {}),
      },
    };
    await db.collection(COLLECTIONS.users).doc(userId).set({ data: created });
    return {
      _id: userId,
      ...created,
    };
  }
}

async function syncUser(db, userDoc) {
  const classIds = await loadClassIds(db, userDoc._id);
  const nextDoc = {
    ...userDoc,
    classIds,
  };
  await db.collection(COLLECTIONS.users).doc(userDoc._id).update({
    data: {
      classIds,
      updatedAt: nowIso(),
    },
  });
  return nextDoc;
}

async function getCurrentUserDoc(db) {
  const openid = getOpenId();
  if (!openid) {
    throw new Error('missing openid');
  }
  const ensured = await ensureUserDoc(db, openid, {
    openid,
    wechatBound: true,
    status: 'active',
    lastLoginAt: nowIso(),
  });
  return syncUser(db, ensured);
}

async function handleGetSession() {
  const db = getDb();
  const userDoc = await getCurrentUserDoc(db);
  return ok(buildSession(mapUser(userDoc)));
}

async function handleInitializeProfile() {
  const db = getDb();
  const openid = getOpenId();
  const timestamp = nowIso();
  const userDoc = await ensureUserDoc(db, openid, {
    openid,
    wechatBound: true,
    status: 'active',
    profileInitialized: true,
    lastActiveAt: timestamp,
    lastLoginAt: timestamp,
    nickname: '微信用户',
    realName: '微信用户',
    intro: '档案已初始化，待补充更多线索。',
  });
  const synced = await syncUser(db, userDoc);
  const user = mapUser(synced);
  return ok({ user, session: buildSession(user) });
}

async function handleLoginWithWechat() {
  const db = getDb();
  const openid = getOpenId();
  const timestamp = nowIso();
  const userDoc = await ensureUserDoc(db, openid, {
    openid,
    wechatBound: true,
    status: 'active',
    lastActiveAt: timestamp,
    lastLoginAt: timestamp,
  });
  const user = mapUser(await syncUser(db, userDoc));
  return ok(buildSession(user));
}

async function handleBindPhoneNumber(event) {
  const db = getDb();
  const openid = getOpenId();
  const timestamp = nowIso();
  const phoneNumber = String(event.phoneNumber || '').trim();
  const phoneMasked = phoneNumber ? `${phoneNumber.slice(0, 3)}****${phoneNumber.slice(-4)}` : undefined;
  const userDoc = await ensureUserDoc(db, openid, {
    openid,
    wechatBound: true,
    status: 'active',
    phoneBound: true,
    phoneMasked,
    lastActiveAt: timestamp,
    lastLoginAt: timestamp,
  });
  const user = mapUser(await syncUser(db, userDoc));
  return ok(buildSession(user));
}

async function handleGetCurrentIdentity(event) {
  const db = getDb();
  const userDoc = await getCurrentUserDoc(db);
  const user = mapUser(userDoc);
  const session = buildSession(user);
  const actingRole = String(event.actingRole || 'guest');
  const classId = String(event.selectedClassId || '').trim();

  let classGroup;
  if (classId) {
    try {
      const classResult = await db.collection(COLLECTIONS.classGroups).doc(classId).get();
      classGroup = classResult.data;
    } catch (error) {
      classGroup = undefined;
    }
  }

  const membershipResult = classId
    ? await db
        .collection(COLLECTIONS.memberships)
        .where({
          classId,
          userId: user.id,
          verifiedStatus: 'verified',
        })
        .limit(1)
        .get()
    : { data: [] };
  const membership = membershipResult.data && membershipResult.data.length ? membershipResult.data[0] : undefined;

  const roles = [];
  if (membership) {
    roles.push('member');
  }
  if (classGroup && Array.isArray(classGroup.founderIds) && classGroup.founderIds.includes(user.id)) {
    roles.push('founder');
  }
  if (classGroup && Array.isArray(classGroup.reviewerIds) && classGroup.reviewerIds.includes(user.id)) {
    roles.push('reviewer');
  }
  if (!roles.length && actingRole === 'applicant') {
    roles.push('applicant');
  }
  if (!roles.length) {
    roles.push('guest');
  }

  const actualRoles = uniqRoles(roles);
  const effectiveActingRole = actualRoles.includes(actingRole) ? actingRole : actualRoles[0] || 'guest';
  const hasVerifiedMemberRole = actualRoles.some((role) => isVerifiedMemberRole(role));
  const hasReviewRole = actualRoles.some((role) => ['founder', 'reviewer'].includes(role));
  return ok({
    userId: user.id,
    classId,
    actingRole: effectiveActingRole,
    actualRoles,
    isClassMember: hasVerifiedMemberRole,
    isFounder: actualRoles.includes('founder'),
    isReviewer: actualRoles.includes('reviewer'),
    canUseCrossClass: hasVerifiedMemberRole && isProfileReady(session),
    canReview:
      hasReviewRole &&
      user.privacy.reviewerAvailable &&
      isProfileReady(session) &&
      (!classGroup || classGroup.status === 'active'),
    canManageGovernance: hasReviewRole && isProfileReady(session),
    phoneBound: !!user.phoneBound,
    profileReady: isProfileReady(session),
  });
}

async function handleUpdatePrivacySettings(event) {
  const db = getDb();
  const openid = getOpenId();
  const partial = event.partial && typeof event.partial === 'object' ? sanitizePrivacyPatch(event.partial) : {};
  const current = await getCurrentUserDoc(db);
  const privacy = {
    ...defaultPrivacy(),
    ...((current && current.privacy) || {}),
    ...partial,
  };
  const updated = await ensureUserDoc(db, openid, {
    privacy,
    wechatBound: true,
    lastActiveAt: nowIso(),
  });
  const synced = await syncUser(db, updated);

  if (event.selectedClassId) {
    await safeAdd(db, COLLECTIONS.auditLogs, {
      classId: String(event.selectedClassId),
      operatorId: openid,
      actionType: 'privacy_settings_updated',
      targetId: openid,
      detail: '更新隐私与审核可用性设置',
      createdAt: nowIso(),
    });
  }

  return ok(mapUser(synced));
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'getSession';
    if (action === 'getSession') {
      return await handleGetSession();
    }
    if (action === 'initializeProfile') {
      return await handleInitializeProfile();
    }
    if (action === 'loginWithWechat') {
      return await handleLoginWithWechat();
    }
    if (action === 'bindPhoneNumber') {
      return await handleBindPhoneNumber(event);
    }
    if (action === 'getCurrentIdentity') {
      return await handleGetCurrentIdentity(event);
    }
    if (action === 'updatePrivacySettings') {
      return await handleUpdatePrivacySettings(event);
    }
    return fail('不支持的 auth action', 'BAD_REQUEST', {
      action,
      supportedActions: [
        'getSession',
        'initializeProfile',
        'loginWithWechat',
        'bindPhoneNumber',
        'getCurrentIdentity',
        'updatePrivacySettings',
      ],
    });
  } catch (error) {
    return fail('auth 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
