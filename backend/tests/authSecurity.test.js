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

  it('1. allows public registration as standard operator without exposing secrets', async () => {
    const res = await request('POST', '/api/auth/register', {
      name: 'Field Operator',
      email: 'operator1@waternet.local',
      password: 'OperatorPassword123!',
      isActive: false,
      tokenVersion: 99,
    });

    assert.equal(res.status, 201);
    assert.ok(res.data.token);
    assert.equal(res.data.user.role, 'operator');
    assert.equal(res.data.user.isActive, true);
    assert.equal(res.data.user.password, undefined);
    assert.equal(res.data.user.activeTokenHash, undefined);
    assert.equal(res.data.user.tokenVersion, undefined);

    operatorToken = res.data.token;
  });

  it('2. allows the four supported roles and rejects unexpected role values on registration', async () => {
    const adminReg = await request('POST', '/api/auth/register', {
      name: 'Reg Admin',
      email: 'regadmin@waternet.local',
      password: 'Password123!',
      role: 'admin',
    });
    assert.equal(adminReg.status, 201);
    assert.equal(adminReg.data.user.role, 'admin');

    const invalidRoleAttempt = await request('POST', '/api/auth/register', {
      name: 'Invalid Role',
      email: 'invalidrole@waternet.local',
      password: 'Password123!',
      role: 'superuser',
    });
    assert.equal(invalidRoleAttempt.status, 400);
  });

  it('3. prevents duplicate email registration', async () => {
    const dup = await request('POST', '/api/auth/register', {
      name: 'Duplicate User',
      email: 'OPERATOR1@waternet.local',
      password: 'OperatorPassword123!',
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'Email is already registered');
  });

  it('4. keeps protected endpoints locked (401) for unauthenticated callers and allows authenticated users', async () => {
    const unauthZones = await request('GET', '/api/zones');
    assert.equal(unauthZones.status, 401);

    const authZones = await request('GET', '/api/zones', null, operatorToken);
    assert.equal(authZones.status, 200);
  });

  it('5. enforces admin-only access on /api/auth/users and /api/audit-logs', async () => {
    const opUsers = await request('GET', '/api/auth/users', null, operatorToken);
    assert.equal(opUsers.status, 403);

    const opAudit = await request('GET', '/api/audit-logs', null, operatorToken);
    assert.equal(opAudit.status, 403);
  });

  it('6. returns consistent 401 on invalid credentials and enforces login rate limit', async () => {
    const badEmail = await request('POST', '/api/auth/login', {
      email: 'nonexistent@waternet.local',
      password: 'WrongPassword123!',
    });
    assert.equal(badEmail.status, 401);
    assert.equal(badEmail.data.error, 'Invalid email or password');

    const badPass = await request('POST', '/api/auth/login', {
      email: 'operator1@waternet.local',
      password: 'WrongPassword123!',
    });
    assert.equal(badPass.status, 401);
    assert.equal(badPass.data.error, 'Invalid email or password');

    for (let i = 0; i < 3; i += 1) {
      await request('POST', '/api/auth/login', {
        email: 'operator1@waternet.local',
        password: 'WrongPassword123!',
      });
    }

    const rateLimited = await request('POST', '/api/auth/login', {
      email: 'operator1@waternet.local',
      password: 'WrongPassword123!',
    });
    assert.equal(rateLimited.status, 429);
  });
});
