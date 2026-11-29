jest.mock('../models/sql', () => ({
  User: { findByPk: jest.fn() },
  Role: { findByPk: jest.fn() }
}));

jest.mock('../models/mongo', () => ({}));

jest.mock('../services/product.service', () => ({
  count: jest.fn()
}));

jest.mock('../services/order.service', () => ({
  count: jest.fn(),
  recent: jest.fn()
}));

var jwt = require('jsonwebtoken');
var config = require('config');
var request = require('supertest');
var app = require('../app');
var sql = require('../models/sql');
var productService = require('../services/product.service');
var orderService = require('../services/order.service');
var es = require('../locales/es.json');

function adminToken() {
  return jwt.sign(
    { sub: '1' },
    config.get('jwt.secret'),
    {
      expiresIn: '1h',
      issuer: config.get('jwt.issuer'),
      audience: config.get('jwt.audience'),
      algorithm: 'HS256'
    }
  );
}

beforeEach(function () {
  jest.clearAllMocks();
  sql.User.findByPk.mockResolvedValue({
    id: 1,
    roleId: 1,
    active: true,
    firstName: 'Admin',
    password_hash: 'hash-super-secreto',
    salt_key: 'salt-super-secreto'
  });
});

describe('F7 dashboard', function () {
  test('GET /admin responde 200 con los totales y los pedidos recientes', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }]
    });
    productService.count.mockResolvedValue(4);
    orderService.count.mockResolvedValue(7);
    orderService.recent.mockResolvedValue([
      {
        id: 'ord-1001',
        total: 1899,
        status: 'PAID',
        createdAt: new Date('2026-11-01'),
        customerName: 'Ana Garcia'
      }
    ]);

    var res = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain('>4<');
    expect(res.text).toContain('>7<');
    expect(res.text).toContain('Ana Garcia');
    expect(res.text).toContain(es.admin.dashboard.status.PAID);
    expect(orderService.recent).toHaveBeenCalledWith(5);
  });

  test('sin products:read:any o orders:read:any responde 403', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'sales',
      permissions: [{ key: 'products:read:any' }]
    });

    var res = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
    expect(productService.count).not.toHaveBeenCalled();
  });

  test('sin sesion redirige a /login', async function () {
    var res = await request(app).get('/admin');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login?next=%2Fadmin');
  });
});
