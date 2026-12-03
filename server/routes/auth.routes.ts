import { Router, Request, Response } from 'express';
import crypto from 'crypto';

export const authRouter = Router();

/**
 * Validate optical store POS credentials against environment configuration
 * (defaults to admin / admin123 when ADMIN_USERNAME / ADMIN_PASSWORD are unset).
 */
authRouter.post('/login', (req: Request, res: Response) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'Username and password are required',
    });
  }

  const expectedUsername = process.env.ADMIN_USERNAME || 'admin';
  const expectedPassword = process.env.ADMIN_PASSWORD || 'admin123';

  const inputUserBuf = Buffer.from(username.trim());
  const expectedUserBuf = Buffer.from(expectedUsername);
  const inputPassBuf = Buffer.from(password);
  const expectedPassBuf = Buffer.from(expectedPassword);

  const userMatch =
    inputUserBuf.length === expectedUserBuf.length &&
    crypto.timingSafeEqual(inputUserBuf, expectedUserBuf);
  const passMatch =
    inputPassBuf.length === expectedPassBuf.length &&
    crypto.timingSafeEqual(inputPassBuf, expectedPassBuf);

  if (!userMatch || !passMatch) {
    return res.status(401).json({
      success: false,
      message: 'Invalid username or password',
    });
  }

  const token = crypto.randomBytes(24).toString('hex');
  return res.json({
    success: true,
    user: { username: expectedUsername },
    token,
  });
});
