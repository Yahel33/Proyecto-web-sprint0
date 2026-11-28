jest.mock('../models/sql', () => ({
  User: { findByPk: jest.fn() },
  Role: { findByPk: jest.fn() },
  Permission: {},
  Product: { CATEGORIES: ['Running', 'Urbanos', 'Training'] }
}));

jest.mock('../models/mongo', () => ({}));

jest.mock('../services/product.service', () => ({
  listAll: jest.fn(),
  findByPk: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  destroy: jest.fn()
}));

jest.mock('../services/variant.service', () => ({
  countByProduct: jest.fn()
}));

jest.mock('../services/inventory.service', () => ({}));

const jwt = require('jsonwebtoken');
const config = require('config');
const request = require('supertest');
const app = require('../app');
const sql = require('../models/sql');
const productService = require('../services/product.service');
const variantService = require('../services/variant.service');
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

const product = {
  id: 11,
  name: 'Tenis prueba SSR',
  brand: 'Stride-Co',
  category: 'Running',
  price: '199.99',
  description: 'Producto de prueba',
  active: true
};

const validForm = {
  name: 'Tenis nuevo',
  brand: 'Stride-Co',
  category: 'Running',
  price: '249.99',
  description: 'Descripcion de prueba',
  active: 'on'
};

describe('F8 administracion de productos', () => {
  beforeEach(() => {
    jest.resetAllMocks();

    withPermissions([
      'products:read:any',
      'products:create:any',
      'products:update:any',
      'products:delete:any'
    ]);

    productService.listAll.mockResolvedValue([product]);
    productService.findByPk.mockResolvedValue(product);
    productService.create.mockResolvedValue({ ...product, id: 12 });
    productService.update.mockResolvedValue(product);
    productService.destroy.mockResolvedValue(1);
    variantService.countByProduct.mockResolvedValue(0);
  });

  test('listado responde HTML con datos y metadatos propios', async () => {
    const res = await authenticated('get', '/admin/products?lang=es');

    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(product.name);
    expect(res.text).toContain(`<title>${es.admin.products.title}</title>`);
    expect(res.text).toContain(es.admin.products.description);
  });

  test('listado vacio muestra su estado traducido', async () => {
    productService.listAll.mockResolvedValue([]);

    const res = await authenticated('get', '/admin/products?lang=es');

    expect(res.status).toBe(200);
    expect(res.text).toContain(es.common.table.empty);
  });

  test('sin sesion redirige al login conservando el destino', async () => {
    const res = await request(app).get('/admin/products');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login?next=%2Fadmin%2Fproducts');
    expect(productService.listAll).not.toHaveBeenCalled();
  });

  test('sin permiso de lectura responde HTML 403', async () => {
    withPermissions([]);

    const res = await authenticated('get', '/admin/products?lang=es');

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
    expect(productService.listAll).not.toHaveBeenCalled();
  });

  test('solo lectura muestra productos sin controles de escritura', async () => {
    withPermissions(['products:read:any']);

    const res = await authenticated('get', '/admin/products');

    expect(res.status).toBe(200);
    expect(res.text).toContain(product.name);
    expect(res.text).not.toContain('href="/admin/products/new"');
    expect(res.text).not.toContain('href="/admin/products/11/edit"');
    expect(res.text).not.toContain('action="/admin/products/11/delete"');
  });

  test.each([
    ['/admin/products', 'create'],
    ['/admin/products/11', 'update'],
    ['/admin/products/11/delete', 'destroy']
  ])('solo lectura no puede escribir en %s', async (path, operation) => {
    withPermissions(['products:read:any']);

    const res = await authenticated('post', path)
      .type('form')
      .send(validForm);

    expect(res.status).toBe(403);
    expect(productService[operation]).not.toHaveBeenCalled();
  });

  test('formulario nuevo responde HTML 200', async () => {
    const res = await authenticated('get', '/admin/products/new?lang=es');

    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.admin.products.newTitle);
    expect(res.text).toContain('name="category"');
    expect(res.text).toContain('action="/admin/products"');
  });

  test('POST invalido conserva valores y no crea registros', async () => {
    const res = await authenticated('post', '/admin/products?lang=es')
      .type('form')
      .send({
        name: 'Tenis capturado',
        category: 'Running',
        price: '-5'
      });

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.admin.products.errors.price);
    expect(res.text).toContain('Tenis capturado');
    expect(res.text).toContain('value="-5"');
    expect(productService.create).not.toHaveBeenCalled();
  });

  test('POST valido crea con precio numerico y redirige', async () => {
    const res = await authenticated('post', '/admin/products')
      .type('form')
      .send(validForm);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/products');
    expect(productService.create).toHaveBeenCalledWith({
      ...validForm,
      price: 249.99,
      active: true
    });
  });

  test('mensaje de creacion aparece una sola vez despues del redirect', async () => {
    const agent = request.agent(app);
    const authorization = `Bearer ${token()}`;

    const createRes = await agent.post('/admin/products?lang=es')
      .set('Authorization', authorization)
      .type('form')
      .send(validForm);

    expect(createRes.status).toBe(302);

    const first = await agent.get('/admin/products')
      .set('Authorization', authorization);

    expect(first.status).toBe(200);
    expect(first.text).toContain(es.admin.products.created);

    const second = await agent.get('/admin/products')
      .set('Authorization', authorization);

    expect(second.status).toBe(200);
    expect(second.text).not.toContain(es.admin.products.created);
  });

  test('editar muestra los valores del producto', async () => {
    const res = await authenticated('get', '/admin/products/11/edit');

    expect(res.status).toBe(200);
    expect(res.text).toContain(product.name);
    expect(res.text).toContain('action="/admin/products/11"');
  });

  test('producto inexistente responde 404', async () => {
    productService.findByPk.mockResolvedValue(null);

    const res = await authenticated('get', '/admin/products/999/edit?lang=es');

    expect(res.status).toBe(404);
    expect(res.text).toContain(es.errors['404'].title);
  });

  test('actualizacion invalida conserva valores y no actualiza', async () => {
    const res = await authenticated('post', '/admin/products/11?lang=es')
      .type('form')
      .send({ ...validForm, category: 'Inexistente' });

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.admin.products.errors.category);
    expect(res.text).toContain(validForm.name);
    expect(productService.update).not.toHaveBeenCalled();
  });

  test('editar permite desactivar y activar un producto', async () => {
    const inactive = { ...validForm };
    delete inactive.active;

    const deactivate = await authenticated('post', '/admin/products/11')
      .type('form')
      .send(inactive);

    expect(deactivate.status).toBe(302);
    expect(productService.update).toHaveBeenLastCalledWith(
      11,
      expect.objectContaining({ active: false, price: 249.99 })
    );

    const activate = await authenticated('post', '/admin/products/11')
      .type('form')
      .send(validForm);

    expect(activate.status).toBe(302);
    expect(productService.update).toHaveBeenLastCalledWith(
      11,
      expect.objectContaining({ active: true })
    );
  });

  test('producto con variantes no se elimina', async () => {
    variantService.countByProduct.mockResolvedValue(2);

    const res = await authenticated('post', '/admin/products/11/delete');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/products');
    expect(variantService.countByProduct).toHaveBeenCalledWith(11);
    expect(productService.destroy).not.toHaveBeenCalled();
  });

  test('producto sin variantes se elimina y redirige', async () => {
    const res = await authenticated('post', '/admin/products/11/delete');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/products');
    expect(productService.destroy).toHaveBeenCalledWith(11);
  });

  test('listado y errores de formulario se traducen al ingles', async () => {
    const list = await authenticated('get', '/admin/products?lang=en');

    expect(list.status).toBe(200);
    expect(list.text).toContain('lang="en"');
    expect(list.text).toContain(en.admin.products.new);

    const invalid = await authenticated('post', '/admin/products?lang=en')
      .type('form')
      .send({ ...validForm, price: '-1' });

    expect(invalid.status).toBe(400);
    expect(invalid.text).toContain(en.admin.products.errors.price);
  });

  test('HTML escapa datos y no expone campos sensibles', async () => {
    productService.listAll.mockResolvedValue([{
      ...product,
      name: '<script>alert(1)</script>'
    }]);

    const res = await authenticated('get', '/admin/products');

    expect(res.status).toBe(200);
    expect(res.text).toContain('&lt;script&gt;');
    expect(res.text).not.toContain('<script>alert(1)</script>');

    for (const secret of [
      'password_hash',
      'salt_key',
      'hash-super-secreto',
      'salt-super-secreto'
    ]) {
      expect(res.text).not.toContain(secret);
    }
  });
});