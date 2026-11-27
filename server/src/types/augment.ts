import type { PlanName } from '../config/index.js';
import type { UserDocument } from '../models/User.js';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    oauthState?: string;
  }
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** The signed-in user (set by loadUser / requireAuth). */
      user?: UserDocument;
      /** The user's effective plan (set by requireAuth). */
      plan?: PlanName;
    }
  }
}

export {};
