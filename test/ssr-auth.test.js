jest.mock('../models/sql', () => ({
  User: { findByPk: jest.fn(), findOne: jest.fn(), create: jest.fn() },
  Role: { findByPk: jest.fn(), findOne: jest.fn() }
}));

jest.mock('../models/mongo', () => ({}));

jest.mock('../utils/password', () => ({
  hashPassword: jest.fn(),
  verifyPassword: jest.fn()
}));

jest.mock('../services/product.service', () => ({
  featured: jest.fn()
}));

var request = require('supertest');
var app = require('../app');
var sql = require('../models/sql');
var es = require('../locales/es.json');
var en = require('../locales/en.json');
var { verifyPassword, hashPassword } = require('../utils/password');
var productService = require('../services/product.service');

var demoUser = {
  id: 1,
  roleId: 1,
  active: true,
  firstName: 'Admin',
  email: 'admin@stride.co',
  password_hash: 'hash-super-secreto',
  salt_key: 'salt-super-secreto'
};

beforeEach(function () {
  jest.clearAllMocks();
  sql.User.findByPk.mockResolvedValue(demoUser);
  sql.User.findOne.mockResolvedValue(demoUser);
  sql.Role.findByPk.mockResolvedValue({
    id: 1,
    name: 'admin',
    permissions: [{ key: 'products:read:any' }, { key: 'orders:read:any' }]
  });
  productService.featured.mockResolvedValue([]);
});

describe('SSR auth (F1): login y logout', function () {
  test('GET /login responde 200 en html', async function () {
    var res = await request(app).get('/login');

    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.auth.login.subtitle);
  });

  test('POST /login con datos invalidos responde 400 con errores por campo traducidos', async function () {
    var res = await request(app).post('/login').send({ email: 'no-es-un-correo', password: '' });

    expect(res.status).toBe(400);
    expect(res.text).toContain(es.auth.validation.emailInvalid);
    expect(res.text).toContain(es.auth.validation.passwordRequired);
  });

  test('POST /login con credenciales incorrectas responde 401 sin poner cookie', async function () {
    verifyPassword.mockResolvedValue(false);

    var res = await request(app).post('/login').send({ email: demoUser.email, password: 'MalaClave1' });

    expect(res.status).toBe(401);
    expect(res.text).toContain(es.auth.invalidCredentials);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('POST /login con usuario inactivo responde 401 sin poner cookie', async function () {
    sql.User.findOne.mockResolvedValue({ ...demoUser, active: false });
    verifyPassword.mockResolvedValue(true);

    var res = await request(app).post('/login').send({ email: demoUser.email, password: 'Admin123' });

    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('POST /login correcto responde 302 y pone la cookie access_token', async function () {
    verifyPassword.mockResolvedValue(true);

    var res = await request(app).post('/login').send({ email: demoUser.email, password: 'Admin123' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin');
    expect(res.headers['set-cookie'][0]).toMatch(/^access_token=/);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(res.headers['set-cookie'][0]).toMatch(/SameSite=Lax/);
  });

  test('POST /login funciona con el correo en mayusculas y con espacios', async function () {
    verifyPassword.mockResolvedValue(true);

    var res = await request(app).post('/login').send({ email: '  Admin@Stride.co  ', password: 'Admin123' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin');
    expect(sql.User.findOne).toHaveBeenCalledWith({ where: { email: 'admin@stride.co' } });
  });

  test('credenciales incorrectas conservan en el formulario el correo normalizado', async function () {
    verifyPassword.mockResolvedValue(false);

    var res = await request(app).post('/login').send({ email: '  Admin@Stride.co  ', password: 'MalaClave1' });

    expect(res.status).toBe(401);
    expect(res.text).toContain('value="admin@stride.co"');
  });

  test('POST /api/auth/login funciona con el correo en mayusculas y con espacios', async function () {
    verifyPassword.mockResolvedValue(true);

    var res = await request(app).post('/api/auth/login').send({ email: '  Admin@Stride.co  ', password: 'Admin123' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(sql.User.findOne).toHaveBeenCalledWith({ where: { email: 'admin@stride.co' } });
  });

  test('POST /api/auth/login con contrasena incorrecta responde 401', async function () {
    verifyPassword.mockResolvedValue(false);

    var res = await request(app).post('/api/auth/login').send({ email: demoUser.email, password: 'MalaClave1' });

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty('message', es.auth.invalidCredentials);
  });

  test.each([
    'https://evil.com',
    '//evil.com',
    '/\\evil.com'
  ])('POST /login ignora next inseguro (%s) y redirige a una ruta interna', async function (next) {
    verifyPassword.mockResolvedValue(true);

    var res = await request(app).post('/login').send({ email: demoUser.email, password: 'Admin123', next: next });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin');
  });

  test('F7: sin orders:read:any el login manda a / y /admin responde 403', async function () {
    sql.Role.findByPk.mockResolvedValue({
      id: 1,
      name: 'sales',
      permissions: [{ key: 'products:read:any' }]
    });
    verifyPassword.mockResolvedValue(true);

    var agent = request.agent(app);
    var loginRes = await agent.post('/login').send({ email: demoUser.email, password: 'Admin123' });

    expect(loginRes.status).toBe(302);
    expect(loginRes.headers.location).toBe('/');

    var res = await agent.get('/admin');

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
  });

  test('ruta protegida sin cookie ni header redirige 302 a /login con el next', async function () {
    var res = await request(app).get('/admin');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login?next=%2Fadmin');
  });

  test('usuario con sesion por cookie pero sin permiso responde la pagina 403', async function () {
    sql.Role.findByPk.mockResolvedValue({ id: 1, name: 'sales', permissions: [] });
    verifyPassword.mockResolvedValue(true);

    var agent = request.agent(app);
    await agent.post('/login').send({ email: demoUser.email, password: 'Admin123' });

    var res = await agent.get('/admin/products');

    expect(res.status).toBe(403);
    expect(res.type).toBe('text/html');
    expect(res.text).toContain(es.errors['403'].title);
  });

  test('POST /logout borra la cookie y redirige a la tienda', async function () {
    verifyPassword.mockResolvedValue(true);
    var agent = request.agent(app);
    await agent.post('/login').send({ email: demoUser.email, password: 'Admin123' });

    var res = await agent.post('/logout');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/');
    expect(res.headers['set-cookie'][0]).toMatch(/^access_token=;/);

    var afterLogout = await agent.get('/admin');
    expect(afterLogout.status).toBe(302);
    expect(afterLogout.headers.location).toBe('/login?next=%2Fadmin');
  });

  test('el mensaje de logout aparece una sola vez', async function () {
    verifyPassword.mockResolvedValue(true);
    var agent = request.agent(app);
    await agent.post('/login').send({ email: demoUser.email, password: 'Admin123' });
    await agent.post('/logout');

    var first = await agent.get('/');
    expect(first.status).toBe(200);
    expect(first.text).toContain(es.auth.logoutSuccess);

    var second = await agent.get('/');
    expect(second.status).toBe(200);
    expect(second.text).not.toContain(es.auth.logoutSuccess);
  });

  test('la pagina de login se traduce a ingles con el selector de idioma', async function () {
    var res = await request(app).get('/login?lang=en');

    expect(res.status).toBe(200);
    expect(res.text).toContain('lang="en"');
    expect(res.text).toContain(en.auth.login.subtitle);
  });

  test('el html de login nunca expone password_hash ni salt_key', async function () {
    var res = await request(app).get('/login');

    expect(res.text).not.toContain('password_hash');
    expect(res.text).not.toContain('salt_key');
    expect(res.text).not.toContain('hash-super-secreto');
    expect(res.text).not.toContain('salt-super-secreto');
  });
});

describe('POST /api/auth/register: rol por defecto', function () {
  test('registrar con roleId del admin crea el usuario con el rol por defecto', async function () {
    hashPassword.mockResolvedValue({ password_hash: 'hash-nuevo', salt_key: 'salt-nuevo' });
    sql.Role.findOne.mockResolvedValue({ id: 3, name: 'user' });
    sql.User.create.mockResolvedValue({ id: 10, email: 'nuevo@stride.co', roleId: 3 });

    var res = await request(app).post('/api/auth/register').send({
      firstName: 'Nuevo',
      lastName: 'Cliente',
      email: 'nuevo@stride.co',
      password: 'Clave123',
      roleId: demoUser.roleId,
      active: false,
      password_hash: 'hackeado',
      salt_key: 'hackeado'
    });

    expect(res.status).toBe(201);
    expect(sql.Role.findOne).toHaveBeenCalledWith({ where: { name: 'user' } });
    expect(sql.User.create).toHaveBeenCalledWith({
      firstName: 'Nuevo',
      lastName: 'Cliente',
      email: 'nuevo@stride.co',
      roleId: 3,
      password_hash: 'hash-nuevo',
      salt_key: 'salt-nuevo'
    });
  });
});
