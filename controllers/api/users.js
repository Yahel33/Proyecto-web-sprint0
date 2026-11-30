const createSqlResourceController = require('./sqlResourceController');
const userService = require('../../services/user.service');

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function isValidationError(err) {
  return err.name === 'SequelizeValidationError' || err.name === 'SequelizeUniqueConstraintError';
}

const base = createSqlResourceController(userService, {
  include: [{ association: 'role' }]
});

module.exports = {
  ...base,

  // password es obligatorio para crear, se hashea en el servicio, nunca se acepta ya hasheado
  async create(req, res, next) {
    if (!req.body.password) {
      return res.status(400).json({ message: req.__('common.invalidData') });
    }
    try {
      const user = await userService.create(req.body);
      res.status(201).json({ message: req.__('common.created'), data: user });
    } catch (err) {
      if (isValidationError(err)) return res.status(400).json({ message: req.__('common.invalidData'), error: err.message });
      next(err);
    }
  },

  // solo cambia password_hash/salt_key si viene password en el body
  async update(req, res, next) {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: req.__('common.invalidId') });
    try {
      const user = await userService.findByPk(id);
      if (!user) return res.status(404).json({ message: req.__('common.notFound') });
      const updated = await userService.update(user, req.body);
      res.json({ message: req.__('common.updated'), data: updated });
    } catch (err) {
      if (isValidationError(err)) return res.status(400).json({ message: req.__('common.invalidData'), error: err.message });
      next(err);
    }
  }
};
