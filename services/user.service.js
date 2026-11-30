const { User } = require('../models/sql');
const { hashPassword } = require('../utils/password');

const ALLOWED_FIELDS = ['firstName', 'lastName', 'email', 'roleId', 'active'];

function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

// lista blanca de campos, nunca acepta password_hash ni salt_key del body
function pickAllowedFields(body) {
  const data = {};
  for (const field of ALLOWED_FIELDS) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  if (data.email !== undefined) data.email = normalizeEmail(data.email);
  return data;
}

module.exports = {
  findAll: (options) => User.findAll(options),
  findByPk: (id, options) => User.findByPk(id, options),

  // password siempre genera un salt y hash nuevos, nunca se acepta hasheado del body
  async create(body) {
    const { password_hash, salt_key } = await hashPassword(body.password);
    return User.create({ ...pickAllowedFields(body), password_hash, salt_key });
  },

  // si body.password viene, regenera salt y hash; si no, deja la contrasena actual
  async update(user, body) {
    const data = pickAllowedFields(body);
    if (body.password) {
      const { password_hash, salt_key } = await hashPassword(body.password);
      data.password_hash = password_hash;
      data.salt_key = salt_key;
    }
    return user.update(data);
  }
};
