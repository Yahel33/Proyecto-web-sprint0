jest.mock('../models/sql', () => ({
  User: { findByPk: jest.fn() },
  Role: { findByPk: jest.fn() }
}));

jest.mock('../models/mongo', () => ({}));

jest.mock('../services/product.service', () => ({
  count: jest.fn()
}));

jest.mock('../services/variant.service', () => ({
  count: jest.fn()
}));

jest.mock('../services/inventory.service', () => ({
  totalStock: jest.fn()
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
var variantService = require('../services/variant.service');
var inventoryService = require('../services/inventory.service');
var orderService = require('../services/order.service');
var es = require('../locales/es.json');
var en = require('../locales/en.json');
var { formatDate } = require('../utils/format');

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
  test('GET /admin responde 200 con las 4 tarjetas y los pedidos recientes', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }, { key: 'inventory:read:any' }]
    });
    productService.count.mockResolvedValue(4);
    variantService.count.mockResolvedValue(6);
    inventoryService.totalStock.mockResolvedValue(113);
    orderService.count.mockResolvedValue(7);
    orderService.recent.mockResolvedValue([
      {
        id: '652f1a9c3b2a1e4567890abc',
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
    expect(res.text).toContain('>6<');
    expect(res.text).toContain('>113<');
    expect(res.text).toContain('>7<');
    expect(res.text).toContain('#890ABC');
    expect(res.text).not.toContain('652f1a9c3b2a1e4567890abc');
    expect(res.text).toContain('Ana Garcia');
    expect(res.text).toContain(es.admin.dashboard.status.PAID);
    expect(res.text).toContain(es.admin.dashboard.quickActions.products);
    expect(res.text).toContain(es.admin.dashboard.quickActions.inventory);
    expect(res.text).toContain(es.admin.dashboard.quickActions.orders);
    expect(res.text).not.toContain(`<p class="tiny">${es.admin.dashboard.description}</p>`);
    expect(res.text).toContain(es.admin.breadcrumb);
    expect(res.text).toContain(formatDate(new Date('2026-11-01'), 'es'));
    expect(orderService.recent).toHaveBeenCalledWith(5);
  });

  test('sin pedidos recientes muestra el mensaje de lista vacia traducido', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }]
    });
    productService.count.mockResolvedValue(0);
    variantService.count.mockResolvedValue(0);
    inventoryService.totalStock.mockResolvedValue(0);
    orderService.count.mockResolvedValue(0);
    orderService.recent.mockResolvedValue([]);

    var res = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain(es.common.table.empty);
  });

  test('sin inventory:read:any no muestra el boton de inventario', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }]
    });
    productService.count.mockResolvedValue(0);
    variantService.count.mockResolvedValue(0);
    inventoryService.totalStock.mockResolvedValue(0);
    orderService.count.mockResolvedValue(0);
    orderService.recent.mockResolvedValue([]);

    var res = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain(es.admin.dashboard.quickActions.products);
    expect(res.text).not.toContain(es.admin.dashboard.quickActions.inventory);
    expect(res.text).toContain(es.admin.dashboard.quickActions.orders);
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

  test('se traduce al ingles con el selector de idioma', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }, { key: 'inventory:read:any' }]
    });
    productService.count.mockResolvedValue(4);
    variantService.count.mockResolvedValue(6);
    inventoryService.totalStock.mockResolvedValue(113);
    orderService.count.mockResolvedValue(7);
    orderService.recent.mockResolvedValue([
      {
        id: '652f1a9c3b2a1e4567890abc',
        total: 1899,
        status: 'PAID',
        createdAt: new Date('2026-11-01'),
        customerName: 'Ana Garcia'
      }
    ]);

    var res = await request(app)
      .get('/admin?lang=en')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain('lang="en"');
    expect(res.text).toContain(en.admin.dashboard.stats.products);
    expect(res.text).toContain(en.admin.dashboard.status.PAID);
    expect(res.text).toContain(en.admin.dashboard.quickActions.products);
    expect(res.text).toContain(formatDate(new Date('2026-11-01'), 'en'));
  });

  test('la fecha del pedido se formatea distinto en es y en', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }]
    });
    productService.count.mockResolvedValue(1);
    variantService.count.mockResolvedValue(1);
    inventoryService.totalStock.mockResolvedValue(1);
    orderService.count.mockResolvedValue(1);
    orderService.recent.mockResolvedValue([
      {
        id: '652f1a9c3b2a1e4567890abc',
        total: 1899,
        status: 'PAID',
        createdAt: new Date('2026-11-01'),
        customerName: 'Ana Garcia'
      }
    ]);

    var esDate = formatDate(new Date('2026-11-01'), 'es');
    var enDate = formatDate(new Date('2026-11-01'), 'en');
    expect(esDate).not.toBe(enDate);

    var esRes = await request(app).get('/admin').set('Authorization', `Bearer ${adminToken()}`);
    var enRes = await request(app).get('/admin?lang=en').set('Authorization', `Bearer ${adminToken()}`);

    expect(esRes.text).toContain(esDate);
    expect(enRes.text).toContain(enDate);
  });
});
