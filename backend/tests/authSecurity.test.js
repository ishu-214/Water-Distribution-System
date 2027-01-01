const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_auth_security';
process.env.NODE_ENV = 'test';
process.env.LOGIN_RATE_LIMIT_MAX = '5';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { User } = require('../src/models');

let mongod;
let apiServer;
let baseUrl;

async function request(method, path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Auth Security & Uniform Access Control', () => {
  let operatorToken;

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_auth_test' } });
    await connectDB(mongod.getUri('water_leakage_auth_test'));

    await new Promise((resolve) => {
      apiServer = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${apiServer.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('1. allows public registration strictly as citizen without exposing secrets', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Public Citizen',
      email: 'citizen1@waternet.local',
      phone: '+1 555 0101',
      password: 'CitizenPassword123!',
      isActive: false,
      tokenVersion: 99,
    });

    assert.equal(res.status, 201);
    assert.ok(res.data.token);
    assert.equal(res.data.user.role, 'citizen');
    assert.equal(res.data.user.department, 'Citizen Portal');
    assert.equal(res.data.user.phone, '+1 555 0101');
    assert.equal(res.data.user.isActive, true);
    assert.equal(res.data.user.password, undefined);
    assert.equal(res.data.user.activeTokenHash, undefined);
    assert.equal(res.data.user.tokenVersion, undefined);

    operatorToken = res.data.token;
  });

  it('2. rejects admin, operator, technician, and unexpected role values on public registration', async () => {
    for (const blockedRole of ['admin', 'operator', 'technician', 'superuser']) {
      const attempt = await request('POST', '/api/auth/register', {
        name: `Blocked ${blockedRole}`,
        email: `blocked_${blockedRole}@waternet.local`,
        password: 'Password123!',
        role: blockedRole,
      });
      assert.equal(attempt.status, 400, `Expected 400 for role=${blockedRole}`);
    }
  });

  it('3. prevents duplicate email registration', async () => {
    const dup = await request('POST', '/api/auth/register', {
      name: 'Duplicate User',
      email: 'CITIZEN1@waternet.local',
      password: 'CitizenPassword123!',
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'Email is already registered');
  });

  it('4. keeps protected endpoints locked (401) for unauthenticated callers and enforces citizen isolation', async () => {
    const unauthZones = await request('GET', '/api/zones');
    assert.equal(unauthZones.status, 401);

    const citizenComplaints = await request('GET', '/api/complaints', null, operatorToken);
    assert.equal(citizenComplaints.status, 200);

    const citizenZones = await request('GET', '/api/zones', null, operatorToken);
    assert.equal(citizenZones.status, 403);
  });

  it('5. enforces admin-only access on /api/auth/users, /api/audit-logs, and staff creation', async () => {
    const citUsers = await request('GET', '/api/auth/users', null, operatorToken);
    assert.equal(citUsers.status, 403);

    const citCreateStaff = await request(
      'POST',
      '/api/auth/users',
      { name: 'X', email: 'x@waternet.local', password: 'Password123!', role: 'operator' },
      operatorToken
    );
    assert.equal(citCreateStaff.status, 403);

    const citAudit = await request('GET', '/api/audit-logs', null, operatorToken);
    assert.equal(citAudit.status, 403);
  });

  it('6. seeds 3 default accounts idempotently, excludes citizen, checks env vars & production guard', async () => {
    const { seedDefaultUsers } = require('../src/seed/seedData');
    const { User } = require('../src/models');

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    await assert.rejects(() => seedDefaultUsers(), /disabled in production/i);

    process.env.NODE_ENV = 'test';
    const prevAdminPw = process.env.SEED_ADMIN_PASSWORD;
    delete process.env.SEED_ADMIN_PASSWORD;
    await assert.rejects(() => seedDefaultUsers(), /SEED_ADMIN_PASSWORD/);

    process.env.SEED_ADMIN_PASSWORD = prevAdminPw || 'Admin@1234';
    process.env.SEED_OPERATOR_PASSWORD = process.env.SEED_OPERATOR_PASSWORD || 'Operator@1234';
    process.env.SEED_TECHNICIAN_PASSWORD = process.env.SEED_TECHNICIAN_PASSWORD || 'Tech@1234';

    const first = await seedDefaultUsers();
    assert.equal(first.admin, 'Created');
    assert.equal(first.operator, 'Created');
    assert.equal(first.technician, 'Created');
    assert.equal(first.citizen, 'Not seeded');

    const second = await seedDefaultUsers();
    assert.equal(second.admin, 'Skipped');
    assert.equal(second.operator, 'Skipped');
    assert.equal(second.technician, 'Skipped');
    assert.equal(await User.countDocuments({ email: /@leakvision\.com$/ }), 3);
    process.env.NODE_ENV = prevNodeEnv;
  });

  it('7. returns consistent 401 on invalid credentials and enforces login rate limit', async () => {
    const badEmail = await request('POST', '/api/auth/login', {
      email: 'nonexistent@waternet.local',
      password: 'WrongPassword123!',
    });
    assert.equal(badEmail.status, 401);
    assert.equal(badEmail.data.error, 'Invalid email or password');

    const badPass = await request('POST', '/api/auth/login', {
      email: 'citizen1@waternet.local',
      password: 'WrongPassword123!',
    });
    assert.equal(badPass.status, 401);
    assert.equal(badPass.data.error, 'Invalid email or password');

    for (let i = 0; i < 3; i += 1) {
      await request('POST', '/api/auth/login', {
        email: 'citizen1@waternet.local',
        password: 'WrongPassword123!',
      });
    }

    const rateLimited = await request('POST', '/api/auth/login', {
      email: 'citizen1@waternet.local',
      password: 'WrongPassword123!',
    });
    assert.equal(rateLimited.status, 429);
  });
});
