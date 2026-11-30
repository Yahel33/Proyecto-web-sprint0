jest.mock('../models/sql', () => ({
  User: { findOne: jest.fn(), create: jest.fn() },
  Role: { findOne: jest.fn() }
}));

jest.mock('../utils/password', () => ({
  hashPassword: jest.fn(),
  verifyPassword: jest.fn()
}));

var sql = require('../models/sql');
var password = require('../utils/password');
var authService = require('../services/auth.service');

beforeEach(function () {
  jest.clearAllMocks();
});

describe('auth.service: normalizacion del correo', function () {
  test('authenticate busca el correo en minusculas y sin espacios', async function () {
    sql.User.findOne.mockResolvedValue(null);

    await authService.authenticate('  Admin@Stride.co  ', 'Admin123');

    expect(sql.User.findOne).toHaveBeenCalledWith({ where: { email: 'admin@stride.co' } });
  });

  test('authenticate no llama a verifyPassword si el usuario esta inactivo', async function () {
    sql.User.findOne.mockResolvedValue({ active: false, password_hash: 'hash' });

    var result = await authService.authenticate('admin@stride.co', 'Admin123');

    expect(result).toBeNull();
    expect(password.verifyPassword).not.toHaveBeenCalled();
  });

  test('authenticate devuelve null con contrasena incorrecta', async function () {
    sql.User.findOne.mockResolvedValue({ active: true, password_hash: 'hash' });
    password.verifyPassword.mockResolvedValue(false);

    var result = await authService.authenticate('admin@stride.co', 'MalaClave1');

    expect(result).toBeNull();
  });

  test('authenticate devuelve el usuario con contrasena correcta', async function () {
    var user = { active: true, password_hash: 'hash' };
    sql.User.findOne.mockResolvedValue(user);
    password.verifyPassword.mockResolvedValue(true);

    var result = await authService.authenticate('admin@stride.co', 'Admin123');

    expect(result).toBe(user);
  });

  test('register guarda el correo en minusculas y sin espacios', async function () {
    password.hashPassword.mockResolvedValue({ password_hash: 'hash', salt_key: 'salt' });
    sql.Role.findOne.mockResolvedValue({ id: 3, name: 'user' });
    sql.User.create.mockResolvedValue({});

    await authService.register({
      firstName: 'Nuevo',
      lastName: 'Usuario',
      email: '  Nuevo@Stride.CO  ',
      password: 'Clave123'
    });

    expect(sql.User.create).toHaveBeenCalledWith(expect.objectContaining({ email: 'nuevo@stride.co' }));
  });

  test('register asigna siempre el rol por defecto e ignora roleId, active, password_hash y salt_key del body', async function () {
    password.hashPassword.mockResolvedValue({ password_hash: 'hash-real', salt_key: 'salt-real' });
    sql.Role.findOne.mockResolvedValue({ id: 3, name: 'user' });
    sql.User.create.mockResolvedValue({});

    await authService.register({
      firstName: 'Nuevo',
      lastName: 'Usuario',
      email: 'nuevo@stride.co',
      password: 'Clave123',
      roleId: 1,
      active: false,
      password_hash: 'hackeado',
      salt_key: 'hackeado'
    });

    expect(sql.Role.findOne).toHaveBeenCalledWith({ where: { name: 'user' } });
    expect(sql.User.create).toHaveBeenCalledWith({
      firstName: 'Nuevo',
      lastName: 'Usuario',
      email: 'nuevo@stride.co',
      roleId: 3,
      password_hash: 'hash-real',
      salt_key: 'salt-real'
    });
  });
});
