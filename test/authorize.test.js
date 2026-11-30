jest.mock('../models/sql', () => ({
  Role: { findByPk: jest.fn() },
  Permission: {}
}));

var sql = require('../models/sql');
var { authorize } = require('../middlewares/authorize');

function mockRes() {
  return { status: jest.fn().mockReturnThis(), json: jest.fn() };
}

function mockReq(overrides) {
  return Object.assign({ originalUrl: '/api/orders/5', __: function (key) { return key; } }, overrides);
}

beforeEach(function () {
  jest.clearAllMocks();
});

describe('authorize con alcance own', function () {
  test('permite sin comparar el dueño si el rol tiene el permiso :any', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'orders:read:any' }]
    });
    var getOwnerId = jest.fn().mockResolvedValue(2);
    var next = jest.fn();

    var middleware = authorize('orders', 'read', 'own', { getOwnerId });
    await middleware(mockReq({ user: { id: 99, roleId: 1 } }), mockRes(), next);

    expect(next).toHaveBeenCalledWith();
    expect(getOwnerId).not.toHaveBeenCalled();
  });

  test('valida el dueño si el rol solo tiene el permiso :own', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 3,
      name: 'user',
      permissions: [{ key: 'orders:read:own' }]
    });
    var getOwnerId = jest.fn().mockResolvedValue(2);
    var next = jest.fn();

    var middleware = authorize('orders', 'read', 'own', { getOwnerId });
    await middleware(mockReq({ user: { id: 2, roleId: 3 } }), mockRes(), next);

    expect(getOwnerId).toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith();
  });

  test('rechaza si el rol solo tiene :own y el dueño no coincide', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 3,
      name: 'user',
      permissions: [{ key: 'orders:read:own' }]
    });
    var getOwnerId = jest.fn().mockResolvedValue(999);
    var next = jest.fn();
    var res = mockRes();

    var middleware = authorize('orders', 'read', 'own', { getOwnerId });
    await middleware(mockReq({ user: { id: 2, roleId: 3 } }), res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test('rechaza si el rol no tiene ni :any ni :own', async function () {
    sql.Role.findByPk.mockResolvedValue({ id: 2, name: 'sales', permissions: [] });
    var next = jest.fn();
    var res = mockRes();

    var middleware = authorize('orders', 'read', 'own');
    await middleware(mockReq({ user: { id: 2, roleId: 2 } }), res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('authorize con alcance any', function () {
  test('rechaza si el rol solo tiene :own y se exige :any', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 3,
      name: 'user',
      permissions: [{ key: 'orders:read:own' }]
    });
    var next = jest.fn();
    var res = mockRes();

    var middleware = authorize('orders', 'read', 'any');
    await middleware(mockReq({ user: { id: 2, roleId: 3 } }), res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});
