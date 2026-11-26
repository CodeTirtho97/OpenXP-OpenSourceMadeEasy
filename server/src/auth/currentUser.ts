import { User } from '../models/User.js';

/** The slice of Octokit we need, so tests can pass a stub. */
export interface UserFetcher {
  rest: { users: { getAuthenticated(): Promise<{ data: { id: number; login: string; avatar_url: string } }> } };
}

/** Upserts the single user from the GITHUB_TOKEN owner. Fails fast if the token is bad. */
export async function bootstrapUser(octokit: UserFetcher) {
  let data;
  try {
    ({ data } = await octokit.rest.users.getAuthenticated());
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 401) throw new Error('GITHUB_TOKEN was rejected by GitHub (401). Check that it is valid and not expired.');
    throw new Error(`Could not reach GitHub to identify the token owner: ${(err as Error).message}`);
  }
  return User.findOneAndUpdate(
    { githubId: data.id },
    { $set: { login: data.login, avatarUrl: data.avatar_url } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
}

/** Single-user app: the one and only user document. */
export async function currentUser() {
  const user = await User.findOne().sort({ createdAt: 1 });
  if (!user) throw new Error('No user found; bootstrapUser() must run at startup');
  return user;
}
