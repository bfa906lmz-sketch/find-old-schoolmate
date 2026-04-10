'use strict';

let cloud;
try {
  cloud = require('wx-server-sdk');
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (error) {
  cloud = null;
}

const FUNCTION_NAME = 'school';
const COLLECTIONS = {
  schools: 'schools',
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

function normalizeSchoolName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function normalizeSchoolCompareName(value) {
  return normalizeSchoolName(value)
    .replace(/^深圳市/, '')
    .replace(/^北京市/, '')
    .replace(/^上海市/, '')
    .replace(/^广州市/, '')
    .replace(/^南山区/, '')
    .replace(/^朝阳区/, '')
    .replace(/^海淀区/, '')
    .replace(/^东城区/, '')
    .replace(/^西城区/, '')
    .replace(/^xx市/, '');
}

function getSchoolVerifyStatus(schoolName) {
  return /实验|一中|中学|小学/.test(schoolName) ? 'verified' : 'pending_review';
}

function mapSchool(doc) {
  if (!doc) {
    return undefined;
  }
  return {
    id: doc._id,
    regionId: doc.regionId,
    schoolName: doc.schoolName,
    schoolType: doc.schoolType,
    aliases: Array.isArray(doc.aliases) ? doc.aliases : [],
    formerNames: Array.isArray(doc.formerNames) ? doc.formerNames : [],
    remark: doc.remark || '',
    verifyStatus: doc.verifyStatus || 'pending_review',
    createdBy: doc.createdBy || '',
    createdAt: doc.createdAt || '',
  };
}

async function safeAddAuditLog(db, detail, targetId, operatorId) {
  try {
    await db.collection(COLLECTIONS.auditLogs).add({
      data: {
        operatorId: operatorId || 'unknown',
        actionType: 'school_created',
        targetId,
        detail,
        createdAt: nowIso(),
      },
    });
  } catch (error) {
    console.warn('school audit log skipped', error);
  }
}

async function handleSearch(event) {
  const db = getDb();
  const regionId = String(event.regionId || '').trim();
  const keyword = String(event.keyword || '').trim().toLowerCase();
  let query = db.collection(COLLECTIONS.schools);
  if (regionId) {
    query = query.where({ regionId });
  }
  const result = await query.limit(100).get();
  const items = (result.data || [])
    .filter((item) => {
      if (!keyword) {
        return true;
      }
      return [item.schoolName, ...(item.aliases || []), ...(item.formerNames || [])]
        .filter(Boolean)
        .some((text) => String(text).toLowerCase().includes(keyword));
    })
    .map(mapSchool);
  return ok(items, ['Region tree expansion and fuzzy ranking can be added later on the server.']);
}

async function handleGetById(event) {
  const id = String(event.id || '').trim();
  if (!id) {
    return fail('缺少学校 id', 'BAD_REQUEST');
  }
  try {
    const db = getDb();
    const result = await db.collection(COLLECTIONS.schools).doc(id).get();
    return ok(mapSchool(result.data));
  } catch (error) {
    return fail('未找到学校', 'NOT_FOUND', { id });
  }
}

async function handleVerify(event) {
  const schoolName = String(event.schoolName || '').trim();
  return ok({
    verifyStatus: getSchoolVerifyStatus(schoolName),
    regionId: String(event.regionId || '').trim(),
    schoolName,
    normalizedAliases: [],
    todo: 'Connect real AI/network verification and official review queue.',
  });
}

async function handleCreate(event) {
  const db = getDb();
  const openid = getOpenId();
  const regionId = String(event.regionId || '').trim();
  const schoolName = String(event.schoolName || '').trim();
  const schoolType = String(event.schoolType || 'other').trim() || 'other';
  const remark = String(event.remark || '').trim();

  if (!regionId) {
    return fail('缺少地域信息', 'BAD_REQUEST');
  }
  if (!schoolName) {
    return fail('请填写学校名称', 'BAD_REQUEST');
  }

  const normalizedName = normalizeSchoolName(schoolName);
  const normalizedCompareName = normalizeSchoolCompareName(schoolName);
  const duplicateResult = await db
    .collection(COLLECTIONS.schools)
    .where({ regionId })
    .limit(100)
    .get();
  const duplicate = (duplicateResult.data || []).find((item) => {
    const existingExact = normalizeSchoolName(item.schoolName);
    const existingCompare = normalizeSchoolCompareName(item.schoolName);
    return existingExact === normalizedName || existingCompare === normalizedCompareName;
  });
  if (duplicate) {
    return fail('该学校已存在，请直接使用现有词条', 'CONFLICT', {
      existingSchoolId: duplicate._id,
      existingSchoolName: duplicate.schoolName,
    });
  }

  const createdAt = nowIso();
  const verifyStatus = getSchoolVerifyStatus(schoolName);
  const addResult = await db.collection(COLLECTIONS.schools).add({
    data: {
      regionId,
      schoolName,
      schoolType,
      aliases: [],
      formerNames: [],
      normalizedName,
      normalizedAliases: [],
      normalizedCompareName,
      remark,
      verifyStatus,
      createdBy: openid || 'anonymous',
      createdAt,
      updatedAt: createdAt,
    },
  });
  const createdDoc = {
    _id: addResult._id,
    regionId,
    schoolName,
    schoolType,
    aliases: [],
    formerNames: [],
    remark,
    verifyStatus,
    createdBy: openid || 'anonymous',
    createdAt,
  };
  await safeAddAuditLog(db, `创建学校词条：${schoolName}`, addResult._id, openid);
  return ok(mapSchool(createdDoc), [
    'Auth / moderation / audit side effects are still minimal and should be hardened in the next backend step.',
  ]);
}

exports.main = async (event = {}) => {
  try {
    const action = event.action || 'verify';
    if (action === 'search') {
      return await handleSearch(event);
    }
    if (action === 'getById') {
      return await handleGetById(event);
    }
    if (action === 'create') {
      return await handleCreate(event);
    }
    if (action === 'verify') {
      return await handleVerify(event);
    }
    return fail('不支持的 school action', 'BAD_REQUEST', {
      action,
      supportedActions: ['search', 'getById', 'verify', 'create'],
    });
  } catch (error) {
    return fail('school 云函数执行失败', 'INTERNAL_ERROR', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
