import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { sendAuth, publicUser, cookieOptions } from '../utils/token.js';
import { verifyGoogleIdToken } from '../utils/firebase.js';

export async function register(req, res) {
  const { name, email, password, role } = req.valid;

  const exists = await User.exists({ email });
  if (exists) throw new AppError(409, 'An account with this email already exists');

  // Never store a plain password. bcrypt adds a random salt and is slow on
  // purpose, so a leaked database is hard to crack.
  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, password: hash, role, provider: 'password' });

  sendAuth(res, user, 201);
}

export async function login(req, res) {
  const { email, password } = req.valid;

  const user = await User.findOne({ email }).select('+password');
  // Same message for "no user" and "wrong password", so an attacker cannot
  // find out which emails are registered.
  const ok = user?.password && (await bcrypt.compare(password, user.password));
  if (!ok) throw new AppError(401, 'Wrong email or password');
  if (user.isBlocked) throw new AppError(403, 'Your account has been blocked');

  sendAuth(res, user);
}

// The browser signs in with Google through Firebase and sends us the Firebase
// ID token. We verify it on the server (never trust the client), then issue
// OUR OWN JWT, so every user, Google or password, is handled the same way.
export async function googleLogin(req, res) {
  const { idToken, role } = req.valid;

  const google = await verifyGoogleIdToken(idToken);
  if (!google.email) throw new AppError(400, 'Google account has no email');

  let user = await User.findOne({ email: google.email.toLowerCase() });
  if (!user) {
    user = await User.create({
      name: google.name || google.email.split('@')[0],
      email: google.email.toLowerCase(),
      photo: google.picture || '',
      role,
      provider: 'google',
    });
  }
  if (user.isBlocked) throw new AppError(403, 'Your account has been blocked');

  sendAuth(res, user);
}

export function logout(req, res) {
  const { maxAge, ...opts } = cookieOptions;
  res.clearCookie('token', opts);
  res.json({ message: 'Logged out' });
}

export function me(req, res) {
  res.json({ user: publicUser(req.user) });
}

export async function updateProfile(req, res) {
  Object.assign(req.user, req.valid);
  await req.user.save();
  res.json({ user: publicUser(req.user) });
}
