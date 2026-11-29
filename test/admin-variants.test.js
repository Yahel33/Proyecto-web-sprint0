jest.mock('../models/sql', () => ({
  User: { findByPk: jest.fn() },
  Role: { findByPk: jest.fn() },
  Permission: {},
  Product: { CATEGORIES: ['Running', 'Urbanos', 'Training'] },
  sequelize: {
    transaction: jest.fn((callback) => callback({}))
  }
}));

jest.mock('../models/mongo', () => ({}));

jest.mock('../services/product.service', () => ({
  listAll: jest.fn(),
  findByPk: jest.fn()
}));

jest.mock('../services/variant.service', () => ({
  findAll: jest.fn(),
  findByPk: jest.fn(),
  create: jest.fn(),
  findBySku: jest.fn()
}));

jest.mock('../services/inventory.service', () => ({
  create: jest.fn(),
  findByVariantId: jest.fn()
}));

jest.mock('../services/order.service', () => ({
  hasOrdersWithProduct: jest.fn()
}));

const jwt = require('jsonwebtoken');
const config = require('config');
const request = require('supertest');
const app = require('../app');
const sql = require('../models/sql');
const productService = require('../services/product.service');
const variantService = require('../services/variant.service');
const inventoryService = require('../services/inventory.service');
const orderService = require('../services/order.service');
const es = require('../locales/es.json');
const en = require('../locales/en.json');

function token() {
  return jwt.sign({ sub: '1' }, config.get('jwt.secret'), {
    expiresIn: '1h',
    issuer: config.get('jwt.issuer'),
    audience: config.get('jwt.audience'),
    algorithm: 'HS256'
  });
}

function withPermissions(keys) {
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
    permissions: keys.map((key) => ({ key }))
  });
}

function authenticated(method, path) {
  return request(app)[method](path)
    .set('Authorization', `Bearer ${token()}`);
}

const products = [
  { id: 1, name: 'Stride Runner X' },
  { id: 2, name: 'Street Motion' }
];

const variant = {
  id: 21,
  productId: 1,
  sku: 'RUN-X-BLK-28',
  size: '28',
  color: 'Negro',
  product: { name: 'Stride Runner X' }
};

const validForm = {
  productId: '1',
  sku: 'NEW-SKU-1',
  size: '26',
  color: 'Rojo'
};

describe('F9 administracion de variantes', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    withPermissions([
      'variants:read:any',
      'variants:create:any',
      'variants:update:any',
      'variants:delete:any'
    ]);

    productService.listAll.mockResolvedValue(products);
    productService.findByPk.mockResolvedValue({ id: 1, name: 'Stride Runner X' });
    variantService.findAll.mockResolvedValue([variant]);
    variantService.findByPk.mockResolvedValue({
      ...variant,
      update: jest.fn().mockResolvedValue({}),
      destroy: jest.fn().mockResolvedValue(undefined)
    });
    variantService.create.mockResolvedValue({ id: 99, ...validForm, productId: 1 });
    variantService.findBySku.mockResolvedValue(null);
    inventoryService.create.mockResolvedValue({ variantId: 99, stock: 0, reserved: 0 });
    inventoryService.findByVariantId.mockResolvedValue({
      variantId: 21,
      stock: 0,
      reserved: 0,
      destroy: jest.fn().mockResolvedValue(undefined)
    });
    orderService.hasOrdersWithProduct.mockResolvedValue(false);
  });

  test('listado responde HTML con el SKU, el producto y el boton de nueva variante', async () => {
    const res = await authenticated('get', '/admin/variants?lang=es');

    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(variant.sku);
    expect(res.text).toContain(variant.product.name);
    expect(res.text).toContain(`<title>${es.admin.variants.title}</title>`);
    expect(res.text).toContain('href="/admin/variants/new"');
  });

  test('sin sesion redirige a /login', async () => {
    const res = await request(app).get('/admin/variants');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login?next=%2Fadmin%2Fvariants');
    expect(variantService.findAll).not.toHaveBeenCalled();
  });

  test('sin permiso de lectura responde 403', async () => {
    withPermissions([]);

    const res = await authenticated('get', '/admin/variants');

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
    expect(variantService.findAll).not.toHaveBeenCalled();
  });

  test('POST valido crea la variante y su inventario en cero', async () => {
    const res = await authenticated('post', '/admin/variants')
      .type('form')
      .send(validForm);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(variantService.create).toHaveBeenCalledWith(
      { productId: 1, sku: 'NEW-SKU-1', size: '26', color: 'Rojo' },
      { transaction: expect.anything() }
    );
    expect(inventoryService.create).toHaveBeenCalledWith(
      { variantId: 99, stock: 0, reserved: 0 },
      { transaction: expect.anything() }
    );

    const variantTransaction = variantService.create.mock.calls[0][1].transaction;
    const inventoryTransaction = inventoryService.create.mock.calls[0][1].transaction;
    expect(inventoryTransaction).toBe(variantTransaction);
  });

  test('SKU repetido responde 400 y no crea la variante', async () => {
    variantService.findBySku.mockResolvedValue({ id: 55, sku: validForm.sku });

    const res = await authenticated('post', '/admin/variants?lang=es')
      .type('form')
      .send(validForm);

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.admin.variants.errors.skuTaken);
    expect(variantService.create).not.toHaveBeenCalled();
    expect(inventoryService.create).not.toHaveBeenCalled();
  });

  test('producto inexistente responde 400 y no crea la variante', async () => {
    productService.findByPk.mockResolvedValue(null);

    const res = await authenticated('post', '/admin/variants?lang=es')
      .type('form')
      .send({ ...validForm, productId: '999' });

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.admin.variants.errors.product);
    expect(variantService.create).not.toHaveBeenCalled();
  });

  test('editar muestra los valores de la variante', async () => {
    const res = await authenticated('get', '/admin/variants/21/edit');

    expect(res.status).toBe(200);
    expect(res.text).toContain(variant.sku);
    expect(res.text).toContain('action="/admin/variants/21"');
  });

  test('variante inexistente al editar responde 404', async () => {
    variantService.findByPk.mockResolvedValue(null);

    const res = await authenticated('get', '/admin/variants/999/edit?lang=es');

    expect(res.status).toBe(404);
    expect(res.text).toContain(es.errors['404'].title);
  });

  test('POST de edicion valido actualiza y redirige', async () => {
    const update = jest.fn().mockResolvedValue({});
    variantService.findByPk.mockResolvedValue({ ...variant, update });
    variantService.findBySku.mockResolvedValue({ id: 21, sku: variant.sku });

    const res = await authenticated('post', '/admin/variants/21')
      .type('form')
      .send({ productId: '1', sku: variant.sku, size: '29', color: 'Blanco' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(update).toHaveBeenCalledWith({
      productId: 1,
      sku: variant.sku,
      size: '29',
      color: 'Blanco'
    });
  });

  test('sin permiso de crear responde 403 en el formulario y el POST', async () => {
    withPermissions(['variants:read:any']);

    const form = await authenticated('get', '/admin/variants/new');
    expect(form.status).toBe(403);

    const res = await authenticated('post', '/admin/variants')
      .type('form')
      .send(validForm);

    expect(res.status).toBe(403);
    expect(variantService.create).not.toHaveBeenCalled();
  });

  test('listado y formulario se traducen al ingles', async () => {
    const list = await authenticated('get', '/admin/variants?lang=en');

    expect(list.status).toBe(200);
    expect(list.text).toContain('lang="en"');
    expect(list.text).toContain(en.admin.variants.new);

    const invalid = await authenticated('post', '/admin/variants?lang=en')
      .type('form')
      .send({ ...validForm, sku: '' });

    expect(invalid.status).toBe(400);
    expect(invalid.text).toContain(en.admin.variants.errors.sku);
  });

  test('elimina la variante y su inventario en la misma transaccion', async () => {
    const inventoryDestroy = jest.fn().mockResolvedValue(undefined);
    const variantDestroy = jest.fn().mockResolvedValue(undefined);

    variantService.findByPk.mockResolvedValue({ ...variant, destroy: variantDestroy });
    inventoryService.findByVariantId.mockResolvedValue({
      variantId: 21,
      stock: 0,
      reserved: 0,
      destroy: inventoryDestroy
    });

    const res = await authenticated('post', '/admin/variants/21/delete');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(variantDestroy).toHaveBeenCalledWith({ transaction: expect.anything() });
    expect(inventoryDestroy).toHaveBeenCalledWith({ transaction: expect.anything() });

    const variantTransaction = variantDestroy.mock.calls[0][0].transaction;
    const inventoryTransaction = inventoryDestroy.mock.calls[0][0].transaction;
    expect(inventoryTransaction).toBe(variantTransaction);
  });

  test('rechaza eliminar si el inventario tiene existencias', async () => {
    const variantDestroy = jest.fn();
    variantService.findByPk.mockResolvedValue({ ...variant, destroy: variantDestroy });
    inventoryService.findByVariantId.mockResolvedValue({
      variantId: 21,
      stock: 5,
      reserved: 0,
      destroy: jest.fn()
    });

    const agent = request.agent(app);
    const authorization = `Bearer ${token()}`;

    const res = await agent.post('/admin/variants/21/delete')
      .set('Authorization', authorization);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(variantDestroy).not.toHaveBeenCalled();

    const list = await agent.get('/admin/variants')
      .set('Authorization', authorization);

    expect(list.text).toContain(es.admin.variants.hasStock);
  });

  test('rechaza eliminar si el producto esta en un pedido', async () => {
    const variantDestroy = jest.fn();
    variantService.findByPk.mockResolvedValue({ ...variant, destroy: variantDestroy });
    orderService.hasOrdersWithProduct.mockResolvedValue(true);

    const agent = request.agent(app);
    const authorization = `Bearer ${token()}`;

    const res = await agent.post('/admin/variants/21/delete')
      .set('Authorization', authorization);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(orderService.hasOrdersWithProduct).toHaveBeenCalledWith(variant.productId);
    expect(variantDestroy).not.toHaveBeenCalled();

    const list = await agent.get('/admin/variants')
      .set('Authorization', authorization);

    expect(list.text).toContain(es.admin.variants.hasOrders);
  });

  test('variante inexistente al eliminar responde 404', async () => {
    variantService.findByPk.mockResolvedValue(null);

    const res = await authenticated('post', '/admin/variants/999/delete?lang=es');

    expect(res.status).toBe(404);
    expect(res.text).toContain(es.errors['404'].title);
  });

  test('sin permiso de eliminar responde 403', async () => {
    withPermissions(['variants:read:any', 'variants:update:any']);

    const res = await authenticated('post', '/admin/variants/21/delete');

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
    expect(variantService.findByPk).not.toHaveBeenCalled();
  });

  test('HTML no expone campos sensibles', async () => {
    const res = await authenticated('get', '/admin/variants');

    expect(res.status).toBe(200);
    for (const secret of ['password_hash', 'salt_key', 'hash-super-secreto', 'salt-super-secreto']) {
      expect(res.text).not.toContain(secret);
    }
  });
});
