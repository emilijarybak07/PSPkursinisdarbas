import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getOrCreateUser, touchUserLastActive } from '../db/users.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { UserSettingsDTO } from '../types/fashion.ts';

export type VerifyIdTokenFn = (token: string) => Promise<DecodedIdToken>;

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: UserSettingsDTO;
}

const defaultVerifyIdToken: VerifyIdTokenFn = (token) => adminAuth.verifyIdToken(token);

export function createRequireAuth(verifyFn: VerifyIdTokenFn = defaultVerifyIdToken) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: Missing token' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Unauthorized: Empty token' });
      return;
    }

    try {
      req.user = await verifyFn(token);
      await touchUserLastActive(req.user.uid);
      next();
    } catch (error) {
      console.error('Error verifying Firebase ID token:', error);
      res.status(401).json({ error: 'Unauthorized: Invalid token' });
      return;
    }
  };
}

export function createOptionalAuth(verifyFn: VerifyIdTokenFn = defaultVerifyIdToken) {
  return async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next();
      return;
    }

    try {
      req.user = await verifyFn(token);
      await touchUserLastActive(req.user.uid);
    } catch {
      // Unverified or expired token on public search routes is ignored rather than trusted
      req.user = undefined;
    }
    next();
  };
}

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!req.user?.uid) {
    res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    return;
  }

  try {
    const dbUser = await getOrCreateUser(req.user.uid, req.user.email ?? '');
    req.dbUser = dbUser;
    if (dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Admin access required.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Failed to verify admin role:', error);
    res.status(500).json({ error: 'Unable to verify permissions right now.' });
  }
};

export const requireAuth = createRequireAuth();
export const optionalAuth = createOptionalAuth();
