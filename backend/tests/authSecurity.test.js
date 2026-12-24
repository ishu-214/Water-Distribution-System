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

describe('Auth Security Hardening', () => {
  let operatorToken;
  let operatorId;
  let adminToken;

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_auth_test' } });
    await connectDB(mongod.getUri('water_leakage_auth_test'));

    await User.create({
      name: 'Seeded Admin',
      email: 'secadmin@waternet.local',
      password: 'AdminPassword123!',
      role: 'admin',
    });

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

  it('1. allows public operator registration and forces operator role without exposing secrets', async () => {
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
    operatorId = res.data.user.id;
  });

  it('2. rejects attempted admin, engineer, and unexpected role registration', async () => {
    const adminAttempt = await request('POST', '/api/auth/register', {
      name: 'Fake Admin',
      email: 'fakeadmin@waternet.local',
      password: 'Password123!',
      role: 'admin',
    });
    assert.equal(adminAttempt.status, 403);

    const engineerAttempt = await request('POST', '/api/auth/register', {
      name: 'Fake Engineer',
      email: 'fakeeng@waternet.local',
      password: 'Password123!',
      role: 'engineer',
    });
    assert.equal(engineerAttempt.status, 403);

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

  it('4. returns consistent 401 on invalid credentials and enforces login rate limit', async () => {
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

    // Exhaust remaining attempts (LOGIN_RATE_LIMIT_MAX=5)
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

  it('5. blocks unauthorized role modification by non-admin users', async () => {
    const res = await request(
      'PUT',
      `/api/auth/users/${operatorId}`,
      { role: 'admin' },
      operatorToken
    );
    assert.equal(res.status, 403);
  });

  it('6. allows authenticated administrator to assign elevated roles and rejects invalid roles', async () => {
    // Use a separate IP header or wait? Same process, so let's sign in admin via a fresh request?
    // Since loginRateLimiter hit 5 above, let's verify admin login works when not rate-limited or test directly:
    // Actually, let's create an admin token via signToken? No, better: test with a different X-Forwarded-For or higher limit!
    // Let's check: rateLimiter uses req.ip, which in Express without trust proxy is 127.0.0.1.
    // Let's sign in admin BEFORE exhausting the rate limiter, or test rate limiting last!
    const adminUser = await User.findOne({ email: 'secadmin@waternet.local' });
    const { signToken, hashToken } = require('../src/middleware/auth');
    adminToken = signToken(adminUser);
    adminUser.activeTokenHash = hashToken(adminToken);
    await adminUser.save();

    const invalidRole = await request(
      'PUT',
      `/api/auth/users/${operatorId}`,
      { role: 'root' },
      adminToken
    );
    assert.equal(invalidRole.status, 400);

    const promote = await request(
      'PUT',
      `/api/auth/users/${operatorId}`,
      { role: 'engineer' },
      adminToken
    );
    assert.equal(promote.status, 200);
    assert.equal(promote.data.role, 'engineer');
  });
});
