import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { setupServer } from 'msw/node';
import { learningResources, programs, techDocs, templates } from '../../src/config/index.js';
import { mapRepoDetails, type GqlRepoDetails } from '../../src/github/mappers.js';
import { Repo } from '../../src/models/Repo.js';
import { User } from '../../src/models/User.js';
import { docsLinksFor } from '../../src/resources/docsLinks.js';
import { onUnhandled, signIn, startDb, testApp } from '../helpers.js';

describe('docsLinksFor (plan §12.1)', () => {
  const expressRepo = {
    fullName: 'acme/api',
    defaultBranch: 'main',
    contributingUrl: 'https://github.com/acme/api/blob/main/CONTRIBUTING.md',
    hasDocsFolder: true,
    languages: [
      { name: 'TypeScript', bytes: 4000 },
      { name: 'JavaScript', bytes: 9000 },
      { name: 'Shell', bytes: 100 },
      { name: 'Dockerfile', bytes: 50 },
    ],
    detectedTech: ['express', 'mongodb', 'node'], // from package.json with express + mongoose
  };

  it('a repo with express + mongoose: CONTRIBUTING → JavaScript/TypeScript → Express → MongoDB (plan acceptance)', () => {
    const titles = docsLinksFor(expressRepo).map((l) => l.title);
    expect(titles).toEqual(['Contributing guide', 'README', 'Project docs folder', 'JavaScript docs', 'TypeScript docs', 'Shell docs', 'Express docs', 'MongoDB docs', 'Node.js docs']);
  });

  it('links the docs folder and CONTRIBUTING on the default branch', () => {
    const links = docsLinksFor({ ...expressRepo, contributingUrl: null, hasContributing: true });
    expect(links.find((l) => l.kind === 'contributing')?.url).toBe('https://github.com/acme/api/blob/main/CONTRIBUTING.md');
    expect(links.find((l) => l.kind === 'docsFolder')?.url).toBe('https://github.com/acme/api/tree/main/docs');
  });

  it('only uses the top 3 languages by size, and skips anything without official docs', () => {
    const links = docsLinksFor({ fullName: 'a/b', languages: [{ name: 'Brainfuck', bytes: 10 }, { name: 'Go', bytes: 5 }], detectedTech: ['unknown-tech'] });
    expect(links.map((l) => l.title)).toEqual(['README', 'Go docs']);
  });

  it('falls back to the primary language and includes testing/reference links and notes', () => {
    const links = docsLinksFor({ fullName: 'a/b', primaryLanguage: 'Java' });
    const java = links.find((l) => l.title === 'Java docs')!;
    expect(java.extra).toEqual([
      { title: 'Reference', url: techDocs.Java.reference },
      { title: 'Testing', url: 'https://junit.org/' },
    ]);
    expect(docsLinksFor({ fullName: 'a/b', primaryLanguage: 'C++' })[1].note).toMatch(/Community reference/);
  });

  it('no CONTRIBUTING and no docs folder → just the README', () => {
    expect(docsLinksFor({ fullName: 'a/b' }).map((l) => l.kind)).toEqual(['readme']);
  });
});

describe('docs folder detection', () => {
  it('comes from the GraphQL details query', () => {
    const d = { docsDir: { __typename: 'Tree' } } as unknown as GqlRepoDetails;
    const base = {
      stargazerCount: 1, forkCount: 0, pushedAt: null, isArchived: false, description: null, licenseInfo: null, primaryLanguage: null,
      languages: { edges: [] }, repositoryTopics: { nodes: [] }, codeOfConduct: null, contributingGuidelines: null, workflows: null, pkg: null, pom: null, req: null,
      pullRequests: { nodes: [] },
    };
    expect(mapRepoDetails({ ...base, ...d }).hasDocsFolder).toBe(true);
    expect(mapRepoDetails({ ...base, docsDir: { __typename: 'Blob' } } as GqlRepoDetails).hasDocsFolder).toBe(false); // a file called "docs"
    expect(mapRepoDetails(base as GqlRepoDetails).hasDocsFolder).toBe(false);
  });
});

describe('config content', () => {
  it('has the learning resources, programs and the three templates', () => {
    expect(learningResources.length).toBeGreaterThanOrEqual(10);
    expect(new Set(learningResources.map((r) => r.tag))).toEqual(new Set(['start-here', 'git', 'github', 'cli', 'practice', 'find-issues', 'communication']));
    expect(learningResources.every((r) => r.blurb && r.kind)).toBe(true); // every Wiki card has a description and a type
    expect(programs.map((p) => p.name)).toEqual(expect.arrayContaining(['Google Summer of Code']));
    expect(templates.map((t) => t.id)).toEqual(['ask-to-work', 'pr-description', 'follow-up']);
    expect(templates.find((t) => t.id === 'pr-description')!.text).toContain('Fixes #{issue}');
  });
});

describe('routes', () => {
  const server = setupServer();
  let stopDb: () => Promise<void>;
  beforeAll(async () => {
    server.listen({ onUnhandledRequest: onUnhandled });
    stopDb = await startDb();
  });
  afterEach(() => server.resetHandlers());
  afterAll(async () => {
    server.close();
    await stopDb();
  });
  beforeEach(() => Promise.all([User.deleteMany({}), Repo.deleteMany({})]));

  it('GET /api/resources is public', async () => {
    const res = await request(testApp().app).get('/api/resources');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ learning: expect.any(Array), programs: expect.any(Array), templates: expect.any(Array) });
  });

  it('GET /api/repos/:id/docs returns the ordered links (signed in)', async () => {
    const { app } = testApp();
    const repo = await Repo.create({ nodeId: 'R1', fullName: 'acme/api', owner: 'acme', languages: [{ name: 'JavaScript', bytes: 10 }], detectedTech: ['express', 'mongodb'], hasContributing: true, defaultBranch: 'main' });
    expect((await request(app).get(`/api/repos/${repo._id}/docs`)).status).toBe(401);
    const agent = await signIn(app, server, { id: 1, login: 'alice' });
    const res = await agent.get(`/api/repos/${repo._id}/docs`);
    expect(res.body.repo).toBe('acme/api');
    expect(res.body.links.map((l: { title: string }) => l.title)).toEqual(['Contributing guide', 'README', 'JavaScript docs', 'Express docs', 'MongoDB docs']);
    expect((await agent.get(`/api/repos/${new Types.ObjectId()}/docs`)).status).toBe(404);
    expect((await agent.get('/api/repos/nope/docs')).status).toBe(404);
  });
});
