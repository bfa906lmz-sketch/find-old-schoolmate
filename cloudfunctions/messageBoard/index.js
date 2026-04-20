'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'messageBoard';
const COLLECTIONS = {
  classGroups: 'classGroups',
  memberships: 'memberships',
  posts: 'posts',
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

function sanitizeString(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

function sanitizePostType(value) {
  const type = sanitizeString(value, 'post');
  return ['post', 'announcement'].includes(type) ? type : 'post';
}

function mapPost(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    classId: doc.classId || '',
    authorId: doc.authorId || '',
    content: doc.content || '',
    type: sanitizePostType(doc.type),
    status: doc.status || 'visible',
    createdAt: doc.createdAt || '',
    replyCount: Number(doc.replyCount) || 0,
  };
}

async function safeAdd(db, collectionName, data) {
  try {
    await db.collection(collectionName).add({ data });
  } catch (error) {
    console.warn(`${collectionName} add skipped`, error);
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

async function loadMembership(db, classId, userId) {
  if (!classId || !userId) {
    return undefined;
  }
  const result = await db
    .collection(COLLECTIONS.memberships)
    .where({
      classId,
      userId,
      verifiedStatus: 'verified',
    })
    .limit(1)
    .get();
  return result.data && result.data.length ? result.data[0] : undefined;
}

async function requireVerifiedMembership(db, classId, userId) {
  const membership = await loadMembership(db, classId, userId);
  if (!membership || membership.isActive === false) {
    throw new Error('FORBIDDEN_MEMBER');
  }
  return membership;
}

async function handleList(event = {}) {
  const db = getDb();
  const classId = sanitizeString(event.classId || event.id);
  const openid = getOpenId() || 'anonymous';
  if (!classId) {
    return fail('缺少班级 id', 'BAD_REQUEST');
  }

  const classGroup = await loadClassGroup(db, classId);
  if (!classGroup) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }
  if (classGroup.status !== 'active') {
    return fail('班级未激活，当前不可查看留言板', 'FORBIDDEN', { classId });
  }

  try {
    await requireVerifiedMembership(db, classId, openid);
  } catch (error) {
    return fail('仅已认证班级成员可查看留言板', 'FORBIDDEN', { classId });
  }

  const result = await db.collection(COLLECTIONS.posts).where({ classId }).limit(100).get();
  const items = (result.data || [])
    .filter((item) => (item.status || 'visible') === 'visible')
    .sort((left, right) => {
      if ((left.type || 'post') !== (right.type || 'post')) {
        return (left.type || 'post') === 'announcement' ? -1 : 1;
      }
      return left.createdAt < right.createdAt ? 1 : -1;
    })
    .map(mapPost);
  return ok(items);
}

async function handleCreate(event = {}) {
  const db = getDb();
  const classId = sanitizeString(event.classId || event.id);
  const content = sanitizeString(event.content);
  const type = sanitizePostType(event.type);
  const openid = getOpenId() || 'anonymous';
  if (!classId) {
    return fail('缺少班级 id', 'BAD_REQUEST');
  }
  if (!content) {
    return fail('留言内容不能为空', 'BAD_REQUEST');
  }

  const classGroup = await loadClassGroup(db, classId);
  if (!classGroup) {
    return fail('未找到班级', 'NOT_FOUND', { classId });
  }
  if (classGroup.status !== 'active') {
    return fail('班级未激活，当前不可发布留言', 'FORBIDDEN', { classId });
  }

  let membership;
  try {
    membership = await requireVerifiedMembership(db, classId, openid);
  } catch (error) {
    return fail('仅已认证班级成员可发布留言', 'FORBIDDEN', { classId });
  }

  const createdAt = nowIso();
  const addResult = await db.collection(COLLECTIONS.posts).add({
    data: {
      classId,
      authorId: openid,
      content,
      type,
      status: 'visible',
      replyCount: 0,
      createdAt,
      updatedAt: createdAt,
    },
  });

  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId,
    operatorId: openid,
    actionType: type === 'announcement' ? 'message_board_create_announcement' : 'message_board_create_post',
    targetId: addResult._id,
    detail: `${membership.role || 'member'} 发布${type === 'announcement' ? '公告' : '留言'}：${content.slice(0, 32)}`,
    createdAt,
  });

  return ok(true);
}

async function handleRemove(event = {}) {
  const db = getDb();
  const postId = sanitizeString(event.postId || event.id);
  const openid = getOpenId() || 'anonymous';
  if (!postId) {
    return fail('缺少留言 id', 'BAD_REQUEST');
  }

  let postDoc;
  try {
    const result = await db.collection(COLLECTIONS.posts).doc(postId).get();
    postDoc = {
      _id: postId,
      ...(result.data || {}),
    };
  } catch (error) {
    return fail('未找到留言', 'NOT_FOUND', { postId });
  }

  const classGroup = await loadClassGroup(db, postDoc.classId);
  if (!classGroup || classGroup.status !== 'active') {
    return fail('班级未激活，当前不可删除留言', 'FORBIDDEN', {
      postId,
      classId: postDoc.classId,
    });
  }

  const membership = await loadMembership(db, postDoc.classId, openid);
  const canManage = membership && ['founder', 'reviewer'].includes(String(membership.role || ''));
  const allowed = postDoc.authorId === openid || canManage;
  if (!allowed) {
    return fail('只有作者或班级治理角色可删除', 'FORBIDDEN', {
      postId,
      classId: postDoc.classId,
    });
  }

  await db.collection(COLLECTIONS.posts).doc(postId).remove();
  await safeAdd(db, COLLECTIONS.auditLogs, {
    classId: postDoc.classId,
    operatorId: openid,
    actionType: 'message_board_remove',
    targetId: postId,
    detail: `删除${sanitizePostType(postDoc.type) === 'announcement' ? '公告' : '留言'}：${sanitizeString(postDoc.content).slice(0, 32)}`,
    createdAt: nowIso(),
  });

  return ok(true);
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'list';
    if (action === 'list') {
      return await handleList(event);
    }
    if (action === 'create') {
      return await handleCreate(event);
    }
    if (action === 'remove') {
      return await handleRemove(event);
    }
    return fail('不支持的 messageBoard action', 'BAD_REQUEST', {
      action,
      supportedActions: ['list', 'create', 'remove'],
    });
  } catch (error) {
    return fail('messageBoard 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
