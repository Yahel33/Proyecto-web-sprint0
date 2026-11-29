const jwt = require('jsonwebtoken');
const config = require('config');
const { User } = require('../models/sql');
const authenticate = require('./authenticate');

// igual que authenticate pero nunca redirige ni da error, solo carga req.user si puede
function authenticateOptional(req, res, next) {
  const token = authenticate.getToken(req);
  if (!token) return next();

  jwt.verify(
    token,
    config.get('jwt.secret'),
    {
      algorithms: ['HS256'],
      issuer: config.get('jwt.issuer'),
      audience: config.get('jwt.audience')
    },
    async function (error, payload) {
      if (error) return next();

      try {
        const user = await User.findByPk(payload.sub);
        if (user && user.active) {
          req.user = user;
        }
        return next();
      } catch (databaseError) {
        return next(databaseError);
      }
    }
  );
}

module.exports = authenticateOptional;
