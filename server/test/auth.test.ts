import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { bootstrapUser } from '../src/auth/currentUser.js';
import { User } from '../src/models/User.js';

let mongod: MongoMemoryServer;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await User.deleteMany({});
});

const fakeOctokit = (id = 1, login = 'octo') => ({
  rest: { users: { getAuthenticated: async () => ({ data: { id, login, avatar_url: 'http://a/1.png' } }) } },
});

describe('bootstrapUser', () => {
  it('creates the user from the token owner', async () => {
    const user = await bootstrapUser(fakeOctokit());
    expect(user?.login).toBe('octo');
    expect(user?.level).toBe(1);
    expect(user?.weeklyGoal).toBe(1);
  });
  it('is idempotent and keeps progress while refreshing profile fields', async () => {
    await bootstrapUser(fakeOctokit());
    await User.updateOne({ githubId: 1 }, { $set: { totalPoints: 120, level: 2 } });
    const again = await bootstrapUser(fakeOctokit(1, 'octo-renamed'));
    expect(await User.countDocuments()).toBe(1);
    expect(again?.login).toBe('octo-renamed');
    expect(again?.totalPoints).toBe(120);
  });
  it('fails fast with a clear message on a rejected token', async () => {
    const bad = {
      rest: {
        users: {
          getAuthenticated: async () => {
            throw Object.assign(new Error('Bad credentials'), { status: 401 });
          },
        },
      },
    };
    await expect(bootstrapUser(bad)).rejects.toThrow(/GITHUB_TOKEN was rejected/);
  });
});

describe('/api/me', () => {
  beforeEach(async () => {
    await bootstrapUser(fakeOctokit());
  });

  it('returns the user', async () => {
    const res = await request(createApp()).get('/api/me');
    expect(res.status).toBe(200);
    expect(res.body.login).toBe('octo');
  });
  it('updates preferences', async () => {
    const res = await request(createApp()).patch('/api/me').send({ preferredLangs: ['Java', 'Python'], weeklyGoal: 3 });
    expect(res.status).toBe(200);
    expect(res.body.preferredLangs).toEqual(['Java', 'Python']);
    expect(res.body.weeklyGoal).toBe(3);
  });
  it('rejects invalid input', async () => {
    const res = await request(createApp()).patch('/api/me').send({ weeklyGoal: -5 });
    expect(res.status).toBe(400);
  });
  it('cannot change points or level through the API', async () => {
    await request(createApp()).patch('/api/me').send({ totalPoints: 99999, level: 7 });
    const user = await User.findOne();
    expect(user?.totalPoints).toBe(0);
    expect(user?.level).toBe(1);
  });
});

describe('optional basic auth', () => {
  const auth = (pw: string) => `Basic ${Buffer.from(`me:${pw}`).toString('base64')}`;

  it('is off when no password is configured', async () => {
    const res = await request(createApp()).get('/api/health');
    expect(res.status).toBe(200);
  });
  it('protects routes when a password is configured, except /api/health', async () => {
    const app = createApp({ appPassword: 's3cret' });
    expect((await request(app).get('/api/health')).status).toBe(200);
    const denied = await request(app).get('/api/me');
    expect(denied.status).toBe(401);
    expect(denied.headers['www-authenticate']).toContain('Basic');
    expect((await request(app).get('/api/me').set('Authorization', auth('wrong'))).status).toBe(401);
  });
  it('allows the right password', async () => {
    await bootstrapUser(fakeOctokit());
    const app = createApp({ appPassword: 's3cret' });
    expect((await request(app).get('/api/me').set('Authorization', auth('s3cret'))).status).toBe(200);
  });
});
