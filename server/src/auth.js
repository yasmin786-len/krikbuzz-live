const jwt = require('jsonwebtoken');
const config = require('./config');
const { User } = require('./models');

const COOKIE = 'kb_token';
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/' };

function signIn(res, user, remember = true) {
  const token = jwt.sign({ sub: String(user._id), v: user.tokenVersion }, config.jwtSecret, { expiresIn: remember ? '30d' : '12h' });
  res.cookie(COOKIE, token, { ...cookieOptions, ...(remember && { maxAge: 30 * 864e5 }) });
  return token;
}
const signOut = (res) => res.clearCookie(COOKIE, cookieOptions);

async function userFromToken(token) {
  if (!token) return null;
  try {
    const { sub, v } = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const user = await User.findById(sub);
    return user && user.tokenVersion === v ? user : null;
  } catch {
    return null;
  }
}

// The role is read from the database on every request, never trusted from the client.
async function requireAuth(req, res, next) {
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  req.user = await userFromToken(bearer || req.cookies?.[COOKIE]);
  if (!req.user) return res.status(401).json({ error: 'Please log in' });
  next();
}
const requireAdmin = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admin access required' }));

const publicUser = (u, hasPassword) => ({
  id: String(u._id), name: u.name, username: u.username, email: u.email, role: u.role, college: u.college, avatar: u.avatar,
  favoriteTeams: u.favoriteTeams, prefs: u.prefs, settings: u.settings, googleConnected: Boolean(u.googleId),
  ...(hasPassword !== undefined && { hasPassword }), createdAt: u.createdAt,
});

module.exports = { COOKIE, signIn, signOut, userFromToken, requireAuth, requireAdmin, publicUser };
