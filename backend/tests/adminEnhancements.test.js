const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_admin_enh';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { User, Notification, AuditLog, SecurityAuditLog, CitizenComplaint } = require('../src/models');
const { signToken, hashToken } = require('../src/middleware/auth');

let mongod;
let apiServer;
let baseUrl;

async function req(method, path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

async function createAuthedUser(name, email, role) {
  const user = new User({ name, email, password: 'Password123!', role });
  const token = signToken(user);
  user.activeTokenHash = hashToken(token);
  await user.save();
  return { user, token };
}

describe('Notifications, Audit Log Bulk Delete, & Admin User Lifecycle', () => {
  let admin;
  let operator;
  let technician;
  let citizen;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri('leakvision_admin_enh_test'));
    await new Promise((resolve) => {
      apiServer = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${apiServer.address().port}`;

    admin = await createAuthedUser('Admin Main', 'adm.enh@leakvision.test', 'admin');
    operator = await createAuthedUser('Op Main', 'op.enh@leakvision.test', 'operator');
    technician = await createAuthedUser('Tech Main', 'tech.enh@leakvision.test', 'technician');
    citizen = await createAuthedUser('Cit Main', 'cit.enh@leakvision.test', 'citizen');
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('allows all 4 roles to delete only their own notifications without affecting others', async () => {
    await Notification.create([
      { recipientId: admin.user._id, type: 't', title: 'Admin Only', message: 'A' },
      { recipientId: technician.user._id, type: 't', title: 'Tech Only', message: 'T' },
      { recipientId: citizen.user._id, type: 't', title: 'Citizen Only', message: 'C' },
      { targetRoles: ['admin', 'operator'], type: 't', title: 'Shared Staff', message: 'S' },
    ]);

    assert.equal((await req('DELETE', '/api/notifications')).status, 401);

    const opDel = await req('DELETE', '/api/notifications', undefined, operator.token);
    assert.equal(opDel.status, 200);
    assert.equal(opDel.data.deletedCount, 1);

    const opList = await req('GET', '/api/notifications', undefined, operator.token);
    assert.equal(opList.data.notifications.length, 0);

    // Admin still sees both Admin Only and Shared Staff!
    const admList = await req('GET', '/api/notifications', undefined, admin.token);
    assert.equal(admList.data.notifications.length, 2);

    assert.equal((await req('DELETE', '/api/notifications', undefined, admin.token)).status, 200);
    assert.equal((await req('DELETE', '/api/notifications', undefined, technician.token)).status, 200);
    assert.equal((await req('DELETE', '/api/notifications', undefined, citizen.token)).status, 200);

    assert.equal((await req('GET', '/api/notifications', undefined, technician.token)).data.notifications.length, 0);
    assert.equal((await req('GET', '/api/notifications', undefined, citizen.token)).data.notifications.length, 0);
  });

  it('enforces admin-only audit log bulk deletion while preserving an immutable security audit trace', async () => {
    await AuditLog.create([
      { userId: operator.user._id, userRole: 'operator', action: 'test_a', module: 'alerts' },
      { userId: operator.user._id, userRole: 'operator', action: 'test_b', module: 'incidents' },
    ]);

    assert.equal((await req('DELETE', '/api/audit-logs', undefined, operator.token)).status, 403);
    assert.equal((await req('DELETE', '/api/audit-logs', undefined, technician.token)).status, 403);
    assert.equal((await req('DELETE', '/api/audit-logs', undefined, citizen.token)).status, 403);

    const delRes = await req('DELETE', '/api/audit-logs', undefined, admin.token);
    assert.equal(delRes.status, 200);
    assert.ok(delRes.data.deletedCount >= 2);

    const secTrace = await SecurityAuditLog.findOne({ action: 'delete_all_audit_logs', actorId: admin.user._id });
    assert.ok(secTrace, 'SecurityAuditLog must record bulk deletion');

    // Second bulk delete must NOT erase the protected audit trace
    await req('DELETE', '/api/audit-logs', undefined, admin.token);
    const protectedLog = await AuditLog.findOne({ action: 'delete_all_audit_logs', protectedFromBulkDelete: true });
    assert.ok(protectedLog, 'Protected audit trace must survive subsequent bulk deletions');
  });

  it('supports user deactivation/reactivation, session invalidation, last-admin protection, and safe user deletion', async () => {
    // Non-admin blocked
    assert.equal((await req('PUT', `/api/auth/users/${technician.user._id}/role`, { isActive: false }, operator.token)).status, 403);
    assert.equal((await req('DELETE', `/api/auth/users/${technician.user._id}`, undefined, operator.token)).status, 403);

    // Last active admin protection (self & role demotion)
    const selfDeact = await req('PUT', `/api/auth/users/${admin.user._id}/role`, { isActive: false }, admin.token);
    assert.equal(selfDeact.status, 400);
    const lastAdminDemote = await req('PUT', `/api/auth/users/${admin.user._id}/role`, { role: 'operator' }, admin.token);
    assert.equal(lastAdminDemote.status, 400);
    const selfDel = await req('DELETE', `/api/auth/users/${admin.user._id}`, undefined, admin.token);
    assert.equal(selfDel.status, 400);

    // Deactivate technician -> existing token rejected (401) and login rejected (403)
    const deactRes = await req('PUT', `/api/auth/users/${technician.user._id}/role`, { isActive: false }, admin.token);
    assert.equal(deactRes.status, 200);
    assert.equal(deactRes.data.user.isActive, false);

    assert.equal((await req('GET', '/api/auth/me', undefined, technician.token)).status, 401);
    assert.equal((await req('POST', '/api/auth/login', { email: 'tech.enh@leakvision.test', password: 'Password123!' })).status, 403);

    // Reactivate technician -> login succeeds
    const actRes = await req('PUT', `/api/auth/users/${technician.user._id}/role`, { isActive: true }, admin.token);
    assert.equal(actRes.status, 200);
    assert.equal((await req('POST', '/api/auth/login', { email: 'tech.enh@leakvision.test', password: 'Password123!' })).status, 200);

    // Citizen submits complaint -> deleting Citizen must soft-delete & preserve complaint
    const cmpRes = await req('POST', '/api/complaints', {
      category: 'pipeline_leakage',
      title: 'Preserve Me Complaint',
      description: 'Historical record test',
      location: 'Sector 7',
      address: '77 Test St',
    }, citizen.token);
    assert.equal(cmpRes.status, 201);

    const softDel = await req('DELETE', `/api/auth/users/${citizen.user._id}`, undefined, admin.token);
    assert.equal(softDel.status, 200);
    assert.equal(softDel.data.deletionMode, 'soft');

    const preservedComplaint = await CitizenComplaint.findById(cmpRes.data._id);
    assert.ok(preservedComplaint, 'Historical complaint must remain intact after user soft-deletion');

    // Deleting user with no history hard-deletes
    const tempUser = await createAuthedUser('Temp No History', 'temp.nohist@leakvision.test', 'operator');
    const hardDel = await req('DELETE', `/api/auth/users/${tempUser.user._id}`, undefined, admin.token);
    assert.equal(hardDel.status, 200);
    assert.equal(hardDel.data.deletionMode, 'hard');
    assert.equal(await User.findById(tempUser.user._id), null);
  });
});
