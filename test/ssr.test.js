jest.mock('../models/sql', () => ({
  User: { findByPk: jest.fn() },
  Role: { findByPk: jest.fn() }
}));

jest.mock('../models/mongo', () => ({}));

jest.mock('../services/product.service', () => ({
  listAll: jest.fn(),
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
var es = require('../locales/es.json');
var en = require('../locales/en.json');
var productService = require('../services/product.service');
var variantService = require('../services/variant.service');
var inventoryService = require('../services/inventory.service');
var orderService = require('../services/order.service');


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
  productService.listAll.mockResolvedValue([]);
  productService.count.mockResolvedValue(0);
  variantService.count.mockResolvedValue(0);
  inventoryService.totalStock.mockResolvedValue(0);
  orderService.count.mockResolvedValue(0);
  orderService.recent.mockResolvedValue([]);
  sql.User.findByPk.mockResolvedValue({
    id: 1,
    roleId: 1,
    active: true,
    firstName: 'Admin',
    password_hash: 'hash-super-secreto',
    salt_key: 'salt-super-secreto'
  });
  sql.Role.findByPk.mockResolvedValue({
    id: 1,
    name: 'admin',
    permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }]
  });
});

describe('Base SSR', function () {
  test('404 en una ruta web responde HTML con codigo 404', async function () {
    var res = await request(app).get('/esto-no-existe');

    expect(res.status).toBe(404);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['404'].title);
  });

  test('404 en /api sigue respondiendo json', async function () {
    var res = await request(app).get('/api/esto-no-existe');

    expect(res.status).toBe(404);
    expect(res.type).toMatch(/json/);
    expect(res.body).toHaveProperty('message', es.common.routeNotFound);
  });

  test('error 500 en una ruta web responde HTML sin mostrar el stack', async function () {
    sql.User.findByPk.mockRejectedValue(new Error('fallo de base de datos'));

    var res = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(500);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['500'].title);
    expect(res.text).not.toContain('fallo de base de datos');
    expect(res.text).not.toContain('.js:');
  });

  test('ruta web protegida sin permiso responde la pagina 403', async function () {
    sql.Role.findByPk.mockResolvedValue({ id: 1, name: 'sales', permissions: [] });

    var res = await request(app)
      .get('/admin/products')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
  });

  test('F7: el dashboard responde 403 si falta orders:read:any', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }]
    });

    var res = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
  });

  test('el selector de idioma en el panel conserva el prefijo /admin', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'admin',
      permissions: [{ key: 'products:read:any' }]
    });

    var res = await request(app)
      .get('/admin/products')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.text).toContain('href="/admin/products?lang=en"');
  });

  test('el selector de idioma en la tienda conserva los demas parametros de la query', async function () {
    var res = await request(app).get('/cart?x=1');

    expect(res.status).toBe(200);
    expect(res.text).toContain('href="/cart?x=1&amp;lang=en"');
  });

  test('el selector de idioma cambia el html de la tienda a ingles', async function () {
    var res = await request(app).get('/cart?lang=en');

    expect(res.status).toBe(200);
    expect(res.text).toContain('lang="en"');
    expect(res.text).toContain(en.store.comingSoon.title);
  });

  test('una pagina proximamente usa su propio title y no el de la capa', async function () {
    var res = await request(app).get('/cart');

    expect(res.status).toBe(200);
    expect(res.text).toContain(`<title>${es.store.comingSoon.title}</title>`);
    expect(res.text).not.toContain(`<title>${es.store.defaultTitle}</title>`);
  });

  test('una pagina web con sesion nunca expone password_hash ni salt_key', async function () {
    var res = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.text).not.toContain('password_hash');
    expect(res.text).not.toContain('salt_key');
    expect(res.text).not.toContain('hash-super-secreto');
    expect(res.text).not.toContain('salt-super-secreto');
  });

  test('el idioma elegido con ?lang=es se mantiene en el siguiente post sin query', async function () {
    var agent = request.agent(app);
    await agent.get('/login?lang=es');

    var res = await agent.post('/login').send({ email: 'no-es-email', password: '' });

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.auth.validation.emailInvalid);
  });

  test('el idioma elegido con ?lang=en se mantiene en el siguiente post sin query', async function () {
    var agent = request.agent(app);
    await agent.get('/login?lang=en');

    var res = await agent.post('/login').send({ email: 'no-es-email', password: '' });

    expect(res.status).toBe(400);
    expect(res.text).toContain(en.auth.validation.emailInvalid);
  });
});
