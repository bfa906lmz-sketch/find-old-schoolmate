'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'user';
const COLLECTIONS = {
  users: 'users',
  memberships: 'memberships',
  classGroups: 'classGroups',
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

function maskName(name) {
  const safeName = String(name || '微信用户');
  if (safeName.length <= 1) {
    return `${safeName}_`;
  }
  if (safeName.length === 2) {
    return `${safeName[0]}_`;
  }
  return `${safeName[0]}_${safeName[safeName.length - 1]}`;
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

function projectUserForViewer(doc, options = {}) {
  const user = mapUser(doc);
  if (!user) {
    return undefined;
  }

  const isSelf = !!options.isSelf;
  const canViewFullProfile = !!options.canViewFullProfile;
  if (isSelf || canViewFullProfile) {
    return user;
  }

  return {
    ...user,
    realName: maskName(user.realName),
    nickname: user.privacy.showAvatar ? user.nickname : '同学',
    avatar: user.privacy.showAvatar ? user.avatar : '',
    intro: user.privacy.showContact ? user.intro : '该同学暂未公开更多信息',
  };
}

function mapMembership(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    userId: doc.userId,
    classId: doc.classId,
    role: doc.role || 'member',
    verifiedStatus: doc.verifiedStatus || 'pending',
    joinedAt: doc.joinedAt || '',
  };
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

async function loadActiveClassIds(db, userId) {
  const classIds = await loadClassIds(db, userId);
  if (!classIds.length) {
    return [];
  }
  const classGroups = await Promise.all(classIds.map((classId) => loadClassGroup(db, classId)));
  return classGroups.filter((item) => item && item.status === 'active').map((item) => item._id);
}

async function hasVerifiedMembership(db, userId, classId) {
  if (!userId || !classId) {
    return false;
  }
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({
      userId,
      classId,
      verifiedStatus: 'verified',
    })
    .limit(1)
    .get();
  return Array.isArray(result.data) && result.data.length > 0;
}

async function hasSharedActiveClass(db, leftUserId, rightUserId) {
  if (!leftUserId || !rightUserId) {
    return false;
  }
  const [leftClassIds, rightClassIds] = await Promise.all([
    loadActiveClassIds(db, leftUserId),
    loadActiveClassIds(db, rightUserId),
  ]);
  const rightClassIdSet = new Set(rightClassIds);
  return leftClassIds.some((classId) => rightClassIdSet.has(classId));
}

async function ensureUserDoc(db, userId) {
  try {
    const result = await db.collection(COLLECTIONS.users).doc(userId).get();
    const classIds = await loadActiveClassIds(db, userId);
    await db.collection(COLLECTIONS.users).doc(userId).update({
      data: {
        openid: result.data && result.data.openid ? result.data.openid : userId,
        status: result.data && result.data.status ? result.data.status : 'active',
        classIds,
        updatedAt: nowIso(),
      },
    });
    return {
      ...result.data,
      _id: userId,
      classIds,
    };
  } catch (error) {
    const createdAt = nowIso();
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
      lastActiveAt: createdAt,
      lastLoginAt: createdAt,
      classIds: [],
      privacy: defaultPrivacy(),
      createdAt,
      updatedAt: createdAt,
    };
    await db.collection(COLLECTIONS.users).doc(userId).set({ data: created });
    return {
      _id: userId,
      ...created,
    };
  }
}

async function handleGetCurrentUser() {
  const db = getDb();
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少用户身份', 'UNAUTHORIZED');
  }
  return ok(projectUserForViewer(await ensureUserDoc(db, openid), { isSelf: true }));
}

async function handleGetById(event) {
  const db = getDb();
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少用户身份', 'UNAUTHORIZED');
  }
  const userId = String(event.userId || '').trim();
  if (!userId) {
    return ok(undefined);
  }
  if (openid !== userId) {
    const canReadUser = await hasSharedActiveClass(db, openid, userId);
    if (!canReadUser) {
      return ok(undefined);
    }
  }
  try {
    const result = await db.collection(COLLECTIONS.users).doc(userId).get();
    return ok(
      projectUserForViewer(
        { ...result.data, _id: userId },
        {
          isSelf: openid === userId,
          canViewFullProfile: false,
        },
      ),
    );
  } catch (error) {
    return ok(undefined);
  }
}

async function handleListClassMembers(event) {
  const db = getDb();
  const classId = String(event.classId || '').trim();
  if (!classId) {
    return ok([]);
  }
  const openid = getOpenId();
  if (!openid) {
    return fail('缺少用户身份', 'UNAUTHORIZED');
  }
  const classGroup = await loadClassGroup(db, classId);
  const canReadMembers = !!classGroup && classGroup.status === 'active' && (await hasVerifiedMembership(db, openid, classId));
  if (!canReadMembers) {
    return fail('仅本班已认证成员可查看成员列表', 'FORBIDDEN', { classId });
  }
  const membershipResult = await db
    .collection(COLLECTIONS.memberships)
    .where({
      classId,
      verifiedStatus: 'verified',
    })
    .limit(100)
    .get();
  const memberships = membershipResult.data || [];
  const items = await Promise.all(
    memberships.map(async (membership) => {
      try {
        const userResult = await db.collection(COLLECTIONS.users).doc(membership.userId).get();
        return {
          membership: mapMembership(membership),
          user: projectUserForViewer(
            { ...userResult.data, _id: membership.userId },
            {
              isSelf: membership.userId === openid,
              canViewFullProfile: false,
            },
          ),
        };
      } catch (error) {
        return undefined;
      }
    }),
  );
  return ok(items.filter(Boolean));
}

async function handleListMockUsers() {
  const db = getDb();
  const result = await db.collection(COLLECTIONS.users).limit(100).get();
  return ok(
    (result.data || [])
      .map((item) => projectUserForViewer(item, { isSelf: item && item._id === getOpenId() }))
      .filter(Boolean),
  );
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'getCurrentUser';
    if (action === 'getCurrentUser') {
      return await handleGetCurrentUser();
    }
    if (action === 'getById') {
      return await handleGetById(event);
    }
    if (action === 'listClassMembers') {
      return await handleListClassMembers(event);
    }
    if (action === 'listMockUsers') {
      return await handleListMockUsers();
    }
    return fail('不支持的 user action', 'BAD_REQUEST', {
      action,
      supportedActions: ['getCurrentUser', 'getById', 'listClassMembers', 'listMockUsers'],
    });
  } catch (error) {
    return fail('user 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
