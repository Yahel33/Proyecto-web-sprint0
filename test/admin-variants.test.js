jest.mock('../models/sql', () => ({
  User: { findByPk: jest.fn() },
  Role: { findByPk: jest.fn() },
  Permission: {}
}));

jest.mock('../models/mongo', () => ({}));

jest.mock('../services/product.service', () => ({
  listAll: jest.fn(),
  findByPk: jest.fn()
}));

jest.mock('../services/variant.service', () => ({
  findAll: jest.fn(),
  findByPk: jest.fn(),
  findBySku: jest.fn(),
  createWithInventory: jest.fn(),
  destroyWithInventory: jest.fn()
}));

jest.mock('../services/inventory.service', () => ({
  findByVariantId: jest.fn()
}));

jest.mock('../services/order.service', () => ({
  hasOrdersWithVariant: jest.fn()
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
      update: jest.fn().mockResolvedValue({})
    });
    variantService.createWithInventory.mockResolvedValue({ id: 99, ...validForm, productId: 1 });
    variantService.destroyWithInventory.mockResolvedValue(undefined);
    variantService.findBySku.mockResolvedValue(null);
    inventoryService.findByVariantId.mockResolvedValue({
      variantId: 21,
      stock: 0,
      reserved: 0
    });
    orderService.hasOrdersWithVariant.mockResolvedValue(false);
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

  test('listado vacio muestra el mensaje traducido y el boton de nueva variante', async () => {
    variantService.findAll.mockResolvedValue([]);

    const res = await authenticated('get', '/admin/variants?lang=es');

    expect(res.status).toBe(200);
    expect(res.text).toContain(es.common.table.empty);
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
    expect(variantService.createWithInventory).toHaveBeenCalledWith({
      productId: 1,
      sku: 'NEW-SKU-1',
      size: '26',
      color: 'Rojo'
    });
  });

  test('mensaje de creacion aparece una sola vez', async () => {
    const agent = request.agent(app);
    const authorization = `Bearer ${token()}`;

    const createRes = await agent.post('/admin/variants')
      .set('Authorization', authorization)
      .type('form')
      .send(validForm);

    expect(createRes.status).toBe(302);

    const first = await agent.get('/admin/variants')
      .set('Authorization', authorization);

    expect(first.status).toBe(200);
    expect(first.text).toContain(es.admin.variants.created);

    const second = await agent.get('/admin/variants')
      .set('Authorization', authorization);

    expect(second.status).toBe(200);
    expect(second.text).not.toContain(es.admin.variants.created);
  });

  test('SKU repetido responde 400 y no crea la variante', async () => {
    variantService.findBySku.mockResolvedValue({ id: 55, sku: validForm.sku });

    const res = await authenticated('post', '/admin/variants?lang=es')
      .type('form')
      .send(validForm);

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.admin.variants.errors.skuTaken);
    expect(variantService.createWithInventory).not.toHaveBeenCalled();
  });

  test('producto inexistente responde 400 y no crea la variante', async () => {
    productService.findByPk.mockResolvedValue(null);

    const res = await authenticated('post', '/admin/variants?lang=es')
      .type('form')
      .send({ ...validForm, productId: '999' });

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.admin.variants.errors.product);
    expect(variantService.createWithInventory).not.toHaveBeenCalled();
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
    expect(variantService.createWithInventory).not.toHaveBeenCalled();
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

  test('elimina la variante llamando a destroyWithInventory con la variante y su inventario', async () => {
    const fetchedVariant = { ...variant };
    const fetchedInventory = { variantId: 21, stock: 0, reserved: 0 };
    variantService.findByPk.mockResolvedValue(fetchedVariant);
    inventoryService.findByVariantId.mockResolvedValue(fetchedInventory);

    const res = await authenticated('post', '/admin/variants/21/delete');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(variantService.destroyWithInventory).toHaveBeenCalledWith(fetchedVariant, fetchedInventory);
  });

  test('rechaza eliminar si el inventario tiene existencias', async () => {
    inventoryService.findByVariantId.mockResolvedValue({ variantId: 21, stock: 5, reserved: 0 });

    const agent = request.agent(app);
    const authorization = `Bearer ${token()}`;

    const res = await agent.post('/admin/variants/21/delete')
      .set('Authorization', authorization);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(variantService.destroyWithInventory).not.toHaveBeenCalled();

    const list = await agent.get('/admin/variants')
      .set('Authorization', authorization);

    expect(list.text).toContain(es.admin.variants.hasStock);
  });

  test('rechaza eliminar si la variante esta en un pedido', async () => {
    variantService.findByPk.mockResolvedValue({ ...variant });
    orderService.hasOrdersWithVariant.mockResolvedValue(true);

    const agent = request.agent(app);
    const authorization = `Bearer ${token()}`;

    const res = await agent.post('/admin/variants/21/delete')
      .set('Authorization', authorization);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(orderService.hasOrdersWithVariant).toHaveBeenCalledWith(variant);
    expect(variantService.destroyWithInventory).not.toHaveBeenCalled();

    const list = await agent.get('/admin/variants')
      .set('Authorization', authorization);

    expect(list.text).toContain(es.admin.variants.hasOrders);
  });

  test('elimina otra variante del mismo producto que no esta en el pedido', async () => {
    variantService.findByPk.mockResolvedValue({ ...variant });
    orderService.hasOrdersWithVariant.mockResolvedValue(false);

    const res = await authenticated('post', '/admin/variants/21/delete');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/variants');
    expect(orderService.hasOrdersWithVariant).toHaveBeenCalledWith(variant);
    expect(variantService.destroyWithInventory).toHaveBeenCalled();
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
