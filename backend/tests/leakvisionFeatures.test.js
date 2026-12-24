const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_leakvision';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const {
  User,
  DistributionZone,
  Pipeline,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  Report,
} = require('../src/models');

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

describe('LEAKVISION ML — Settings, Pagination, & Delete All Demo Data', () => {
  let token;
  let userEmail = 'settingsuser@waternet.local';

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'leakvision_features_test' } });
    await connectDB(mongod.getUri('leakvision_features_test'));

    await new Promise((resolve) => {
      apiServer = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${apiServer.address().port}`;

    const reg = await request('POST', '/api/auth/register', {
      name: 'Original Name',
      email: userEmail,
      password: 'Password123!',
    });
    token = reg.data.token;
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('supports pagination (?page=1&limit=10 and ?page=2&limit=10) with >10 records', async () => {
    const zoneDocs = Array.from({ length: 13 }, (_, i) => ({
      zoneCode: `ZONE-PG-${i + 1}`,
      name: `Paginated Zone ${i + 1}`,
      district: 'North',
      targetPressureBar: 3.5,
      isDemoData: true,
      source: 'seed_demo',
    }));
    await DistributionZone.insertMany(zoneDocs);

    const p1 = await request('GET', '/api/zones?page=1&limit=10', null, token);
    assert.equal(p1.status, 200);
    assert.equal(p1.data.data.length, 10);
    assert.equal(p1.data.pagination.total, 13);
    assert.equal(p1.data.pagination.totalPages, 2);

    const p2 = await request('GET', '/api/zones?page=2&limit=10', null, token);
    assert.equal(p2.status, 200);
    assert.equal(p2.data.data.length, 3);
    assert.equal(p2.data.pagination.page, 2);
  });

  it('deletes only system-generated demo data via DELETE /api/demo while preserving users and user-created records', async () => {
    const userZone = await DistributionZone.create({
      zoneCode: 'USER-KEEP-01',
      name: 'User Owned Zone',
      district: 'West',
      targetPressureBar: 4.0,
      isDemoData: false,
      source: 'user',
    });

    const delRes = await request('DELETE', '/api/demo', null, token);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.deleted.zones, 13);

    assert.equal(await User.countDocuments(), 1);
    assert.ok(await DistributionZone.findById(userZone._id));
    assert.equal(await DistributionZone.countDocuments({ isDemoData: true }), 0);
  });

  it('updates profile full name (keeping email read-only) and securely updates password', async () => {
    const profRes = await request(
      'PUT',
      '/api/auth/profile',
      { name: 'Updated Engineer Name', email: 'hacked@evil.com' },
      token
    );
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.user.name, 'Updated Engineer Name');
    assert.equal(profRes.data.user.email, userEmail);

    const badPw = await request(
      'PUT',
      '/api/auth/password',
      { currentPassword: 'WrongPassword!', newPassword: 'NewPassword123!', confirmNewPassword: 'NewPassword123!' },
      token
    );
    assert.equal(badPw.status, 401);

    const goodPw = await request(
      'PUT',
      '/api/auth/password',
      { currentPassword: 'Password123!', newPassword: 'NewPassword123!', confirmNewPassword: 'NewPassword123!' },
      token
    );
    assert.equal(goodPw.status, 200);

    const loginNew = await request('POST', '/api/auth/login', {
      email: userEmail,
      password: 'NewPassword123!',
    });
    assert.equal(loginNew.status, 200);
  });
});
