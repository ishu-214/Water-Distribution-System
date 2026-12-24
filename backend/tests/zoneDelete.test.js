const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_zone_delete';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { User, DistributionZone } = require('../src/models');
const { signToken, hashToken } = require('../src/middleware/auth');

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

describe('Distribution Zone Deletion Endpoint (DELETE /api/zones/:id)', () => {
  const tokens = {};
  let keepZone;
  const zonesToDelete = {};

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_zone_delete_test' } });
    await connectDB(mongod.getUri('water_leakage_zone_delete_test'));

    for (const role of ['admin', 'engineer', 'operator', 'viewer']) {
      const user = await User.create({
        name: `Zone ${role}`,
        email: `zone-${role}@waternet.local`,
        password: 'Password123!',
        role,
      });
      const token = signToken(user);
      user.activeTokenHash = hashToken(token);
      await user.save();
      tokens[role] = token;

      zonesToDelete[role] = await DistributionZone.create({
        zoneCode: `ZONE-DEL-${role.toUpperCase()}`,
        name: `Zone ${role}`,
        district: 'North',
        targetPressureBar: 3.5,
      });
    }

    keepZone = await DistributionZone.create({
      zoneCode: 'ZONE-KEEP-01',
      name: 'Zone To Keep',
      district: 'South',
      targetPressureBar: 4.0,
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

  it('rejects unauthenticated deletion with HTTP 401', async () => {
    const res = await request('DELETE', `/api/zones/${keepZone._id}`, null, null);
    assert.equal(res.status, 401);
    const stillExists = await DistributionZone.findById(keepZone._id);
    assert.ok(stillExists);
  });

  it('rejects invalid zone ID with HTTP 400', async () => {
    const res = await request('DELETE', '/api/zones/not-a-valid-object-id', null, tokens.operator);
    assert.equal(res.status, 400);
  });

  for (const role of ['admin', 'engineer', 'operator', 'viewer']) {
    it(`allows authenticated ${role} to delete a distribution zone and leaves other zones intact`, async () => {
      const targetId = zonesToDelete[role]._id;
      const res = await request('DELETE', `/api/zones/${targetId}`, null, tokens[role]);
      assert.equal(res.status, 200);
      assert.equal(res.data.message, 'Distribution zone deleted');

      const deletedDoc = await DistributionZone.findById(targetId);
      assert.equal(deletedDoc, null);

      const remainingDoc = await DistributionZone.findById(keepZone._id);
      assert.ok(remainingDoc);
    });
  }

  it('returns 404 when deleting an already-deleted zone', async () => {
    const res = await request('DELETE', `/api/zones/${zonesToDelete.admin._id}`, null, tokens.admin);
    assert.equal(res.status, 404);
  });
});
