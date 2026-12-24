const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_pipeline_delete';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { User, DistributionZone, Pipeline } = require('../src/models');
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

describe('Pipeline Deletion Endpoint (DELETE /api/pipelines/:id)', () => {
  const tokens = {};
  let keepPipeline;
  const pipesToDelete = {};

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_pipeline_delete_test' } });
    await connectDB(mongod.getUri('water_leakage_pipeline_delete_test'));

    const zone = await DistributionZone.create({
      zoneCode: 'ZONE-PIPE-TEST',
      name: 'Pipeline Test Zone',
      district: 'Central',
      targetPressureBar: 3.8,
    });

    for (const role of ['admin', 'engineer', 'operator', 'viewer']) {
      const user = await User.create({
        name: `Pipe ${role}`,
        email: `pipe-${role}@waternet.local`,
        password: 'Password123!',
        role,
      });
      const token = signToken(user);
      user.activeTokenHash = hashToken(token);
      await user.save();
      tokens[role] = token;

      pipesToDelete[role] = await Pipeline.create({
        pipelineCode: `PIPE-DEL-${role.toUpperCase()}`,
        name: `Pipeline ${role}`,
        zoneId: zone._id,
        material: 'ductile_iron',
        diameterMm: 300,
        lengthMeters: 1000,
        installYear: 2018,
      });
    }

    keepPipeline = await Pipeline.create({
      pipelineCode: 'PIPE-KEEP-01',
      name: 'Pipeline To Keep',
      zoneId: zone._id,
      material: 'hdpe',
      diameterMm: 250,
      lengthMeters: 850,
      installYear: 2020,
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
    const res = await request('DELETE', `/api/pipelines/${keepPipeline._id}`, null, null);
    assert.equal(res.status, 401);
    const stillExists = await Pipeline.findById(keepPipeline._id);
    assert.ok(stillExists);
  });

  it('rejects invalid pipeline ID with HTTP 400', async () => {
    const res = await request('DELETE', '/api/pipelines/invalid-object-id', null, tokens.operator);
    assert.equal(res.status, 400);
  });

  for (const role of ['admin', 'engineer', 'operator', 'viewer']) {
    it(`allows authenticated ${role} to delete a pipeline and leaves other pipelines intact`, async () => {
      const targetId = pipesToDelete[role]._id;
      const res = await request('DELETE', `/api/pipelines/${targetId}`, null, tokens[role]);
      assert.equal(res.status, 200);
      assert.equal(res.data.message, 'Pipeline deleted');

      const deletedDoc = await Pipeline.findById(targetId);
      assert.equal(deletedDoc, null);

      const remainingDoc = await Pipeline.findById(keepPipeline._id);
      assert.ok(remainingDoc);
    });
  }

  it('returns 404 when deleting an already-deleted pipeline', async () => {
    const res = await request('DELETE', `/api/pipelines/${pipesToDelete.admin._id}`, null, tokens.admin);
    assert.equal(res.status, 404);
  });
});
