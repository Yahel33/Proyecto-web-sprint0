jest.mock('../models/sql', () => ({
  User: { create: jest.fn() }
}));

jest.mock('../utils/password', () => ({
  hashPassword: jest.fn()
}));

var sql = require('../models/sql');
var password = require('../utils/password');
var userService = require('../services/user.service');

beforeEach(function () {
  jest.clearAllMocks();
});

describe('user.service.create', function () {
  test('hashea el password y guarda solo los campos de la lista blanca', async function () {
    password.hashPassword.mockResolvedValue({ password_hash: 'hash-nuevo', salt_key: 'salt-nuevo' });
    sql.User.create.mockResolvedValue({});

    await userService.create({
      firstName: 'Ana',
      lastName: 'Lopez',
      email: '  Ana@Stride.CO  ',
      roleId: 2,
      active: true,
      password: 'Clave123',
      password_hash: 'hackeado',
      salt_key: 'hackeado'
    });

    expect(password.hashPassword).toHaveBeenCalledWith('Clave123');
    expect(sql.User.create).toHaveBeenCalledWith({
      firstName: 'Ana',
      lastName: 'Lopez',
      email: 'ana@stride.co',
      roleId: 2,
      active: true,
      password_hash: 'hash-nuevo',
      salt_key: 'salt-nuevo'
    });
  });
});

describe('user.service.update', function () {
  test('sin password no toca password_hash ni salt_key', async function () {
    var user = { update: jest.fn().mockResolvedValue({}) };

    await userService.update(user, { firstName: 'Ana actualizada' });

    expect(password.hashPassword).not.toHaveBeenCalled();
    expect(user.update).toHaveBeenCalledWith({ firstName: 'Ana actualizada' });
  });

  test('con password regenera salt y hash', async function () {
    password.hashPassword.mockResolvedValue({ password_hash: 'hash-regenerado', salt_key: 'salt-regenerado' });
    var user = { update: jest.fn().mockResolvedValue({}) };

    await userService.update(user, { password: 'ClaveNueva456' });

    expect(password.hashPassword).toHaveBeenCalledWith('ClaveNueva456');
    expect(user.update).toHaveBeenCalledWith({
      password_hash: 'hash-regenerado',
      salt_key: 'salt-regenerado'
    });
  });

  test('ignora password_hash y salt_key enviados directo en el body', async function () {
    var user = { update: jest.fn().mockResolvedValue({}) };

    await userService.update(user, { password_hash: 'hackeado', salt_key: 'hackeado' });

    expect(user.update).toHaveBeenCalledWith({});
  });
});
