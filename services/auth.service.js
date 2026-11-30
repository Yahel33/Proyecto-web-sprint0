const { User, Role } = require('../models/sql');
const { hashPassword, verifyPassword } = require('../utils/password');
const jwt = require('jsonwebtoken');
const config = require('config');

// el email es case-insensitive: minusculas y sin espacios, igual en toda la app
function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

// el registro publico siempre usa el rol por defecto, nunca el que venga en el body
async function defaultRoleId() {
  const role = await Role.findOne({ where: { name: config.get('auth.defaultRole') } });
  return role ? role.id : null;
}

// crea un usuario con la contrasena hasheada, el rol por defecto y sin aceptar active/password_hash/salt_key del body
async function register({ firstName, lastName, email, password }) {
  const { password_hash, salt_key } = await hashPassword(password);
  const roleId = await defaultRoleId();
  return User.create({ firstName, lastName, email: normalizeEmail(email), roleId, password_hash, salt_key });
}

// valida credenciales, lo reutiliza el login de la api y el login web
async function authenticate(email, password) {
  const user = await User.findOne({ where: { email: normalizeEmail(email) } });
  if (!user || !user.active) return null;

  const passwordOk = await verifyPassword(password, user.password_hash);
  return passwordOk ? user : null;
}

function issueToken(user) {
  return jwt.sign(
    { sub: String(user.id) },
    config.get('jwt.secret'),
    {
      expiresIn: config.get('jwt.expiresIn'),
      issuer: config.get('jwt.issuer'),
      audience: config.get('jwt.audience'),
      algorithm: 'HS256'
    }
  );
}

module.exports = { register, authenticate, issueToken };
