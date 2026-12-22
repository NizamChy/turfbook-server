import jwt from 'jsonwebtoken';

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

export function signToken(user) {
  // Keep the payload small: who the user is and what role they have.
  // Never put a password or other secrets in a JWT: anyone can decode it.
  return jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

export const cookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it, so XSS cannot steal it
  secure: process.env.NODE_ENV === 'production', // HTTPS only on the live site
  sameSite: 'lax', // not sent on cross-site POSTs, which blocks most CSRF
  maxAge: SEVEN_DAYS,
  path: '/',
};

export function sendAuth(res, user, status = 200) {
  res.cookie('token', signToken(user), cookieOptions);
  res.status(status).json({ user: publicUser(user) });
}

export function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    photo: user.photo,
    phone: user.phone,
    role: user.role,
    provider: user.provider,
  };
}
