jest.mock('../models/sql', () => ({
      User: { findByPk: jest.fn() },
      Role: { findByPk: jest.fn() },
      Product: { CATEGORIES: ['Running', 'Urbanos', 'Training'] }
    }));
    jest.mock('../models/mongo', () => ({}));
    jest.mock('../services/product.service', () => ({
      CATEGORIES: ['Running', 'Urbanos', 'Training'],
      featured: jest.fn(),
      listActive: jest.fn(),
      findActiveDetail: jest.fn()
    }));

    var jwt = require('jsonwebtoken');
    var config = require('config');
    var request = require('supertest');
    var app = require('../app');
    var sql = require('../models/sql');
    var productService = require('../services/product.service');
    var es = require('../locales/es.json');
    var en = require('../locales/en.json');

    function sessionToken() {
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

    var runner = {
      id: 1,
      name: 'Stride Runner X',
      brand: 'Stride-Co',
      category: 'Running',
      price: 1899,
      active: true
    };

    var onePage = { page: 1, totalPages: 1, pages: [1] };

    beforeEach(function () {
      jest.clearAllMocks();
    });

    describe('F2 inicio y catalogo', function () {
      test('GET / responde HTML con los destacados', async function () {
        productService.featured.mockResolvedValue([runner]);

        var res = await request(app).get('/');

        expect(res.status).toBe(200);
        expect(res.type).toBe('text/html');
        expect(res.text).toContain('Stride Runner X');
        expect(res.text).toContain(`<title>${es.store.home.title}</title>`);
      });

      test('GET /products muestra los productos', async function () {
        productService.listActive.mockResolvedValue({ products: [runner], pagination: onePage });

        var res = await request(app).get('/products');

        expect(res.status).toBe(200);
        expect(res.text).toContain('Stride Runner X');
        expect(res.text).toContain(`<title>${es.store.catalog.title}</title>`);
      });

      test('catalogo vacio muestra el mensaje', async function () {
        productService.listActive.mockResolvedValue({ products: [], pagination: onePage });

        var res = await request(app).get('/products');

        expect(res.status).toBe(200);
        expect(res.text).toContain(es.store.catalog.empty);
      });

      test('la busqueda llega al servicio', async function () {
        productService.listActive.mockResolvedValue({ products: [runner], pagination: onePage });

        await request(app).get('/products?q=runner&category=Running&page=2');

        expect(productService.listActive).toHaveBeenCalledWith({
          q: 'runner',
          category: 'Running',
          page: '2'
        });
      });

      test('el filtro de categoria llega al servicio', async function () {
        productService.listActive.mockResolvedValue({ products: [runner], pagination: onePage });

        await request(app).get('/products?category=Running');

        expect(productService.listActive).toHaveBeenCalledWith({
          q: undefined,
          category: 'Running',
          page: undefined
        });
      });

      test('los enlaces de paginacion conservan la busqueda y la categoria', async function () {
        var threePages = { page: 1, totalPages: 3, pages: [1, 2, 3] };
        productService.listActive.mockResolvedValue({ products: [runner], pagination: threePages });

        var res = await request(app).get('/products?q=runner&category=Running');

        expect(res.status).toBe(200);
        expect(res.text).toContain('href="/products?q=runner&amp;category=Running&amp;page=2"');
      });

      test('el catalogo se muestra en ingles con ?lang=en', async function () {
        productService.listActive.mockResolvedValue({ products: [runner], pagination: onePage });

        var res = await request(app).get('/products?lang=en');

        expect(res.status).toBe(200);
        expect(res.text).toContain('lang="en"');
        expect(res.text).toContain(en.store.catalog.heading);
      });

      test('el html no contiene password_hash ni salt_key', async function () {
        productService.listActive.mockResolvedValue({ products: [runner], pagination: onePage });

        var res = await request(app).get('/products');

        expect(res.text).not.toContain('password_hash');
        expect(res.text).not.toContain('salt_key');
      });
    });
    describe('header de la tienda con autenticacion opcional', function () {
      test('GET / con cookie valida muestra el nombre y el boton de cerrar sesion', async function () {
        productService.featured.mockResolvedValue([]);
        sql.User.findByPk.mockResolvedValue({
          id: 1,
          roleId: 1,
          active: true,
          firstName: 'Marisol',
          password_hash: 'hash-super-secreto',
          salt_key: 'salt-super-secreto'
        });
        sql.Role.findByPk.mockResolvedValue({ id: 1, name: 'user', permissions: [] });

        var res = await request(app).get('/').set('Cookie', `access_token=${sessionToken()}`);

        expect(res.status).toBe(200);
        expect(res.text).toContain('Marisol');
        expect(res.text).toContain(es.layout.nav.logout);
        expect(res.text).not.toContain(es.layout.nav.signIn);
      });

      test('GET / con cookie invalida responde 200 como visitante con Iniciar sesion', async function () {
        productService.featured.mockResolvedValue([]);

        var res = await request(app).get('/').set('Cookie', 'access_token=token-invalido');

        expect(res.status).toBe(200);
        expect(res.text).toContain(es.layout.nav.signIn);
        expect(sql.User.findByPk).not.toHaveBeenCalled();
      });
    });

    var shoe = {
      id: 1,
      name: 'Stride Runner X',
      brand: 'Stride-Co',
      category: 'Running',
      price: 1899,
      description: 'Ligereza y amortiguacion para tus kilometros diarios',
      active: true,
      variants: [
        { id: 1, sku: 'SR-26-N', size: '26', color: 'Negro', inventory: { stock: 20, reserved: 2 } }
      ]
    };

    describe('F3 detalle de producto', function () {
      test('GET /products/1 muestra el producto y las existencias', async function () {
        productService.findActiveDetail.mockResolvedValue(shoe);

        var res = await request(app).get('/products/1');

        expect(res.status).toBe(200);
        expect(res.type).toBe('text/html');
        expect(res.text).toContain('Stride Runner X');
        expect(res.text).toContain('<title>Stride Runner X | Stride-Co</title>');
        expect(res.text).toContain('18 disponibles');
      });

      test('producto que no existe responde 404', async function () {
        productService.findActiveDetail.mockResolvedValue(null);

        var res = await request(app).get('/products/999');

        expect(res.status).toBe(404);
        expect(res.type).toBe('text/html');
        expect(res.text).toContain(es.errors['404'].title);
      });

      test('id que no es numero responde 404', async function () {
        var res = await request(app).get('/products/abc');

        expect(res.status).toBe(404);
        expect(productService.findActiveDetail).not.toHaveBeenCalled();
      });

      test('el detalle se muestra en ingles con ?lang=en', async function () {
        productService.findActiveDetail.mockResolvedValue(shoe);

        var res = await request(app).get('/products/1?lang=en');

        expect(res.status).toBe(200);
        expect(res.text).toContain(en.store.detail.back);
        expect(res.text).toContain('18 available');
      });

      test('el html no contiene password_hash ni salt_key', async function () {
        productService.findActiveDetail.mockResolvedValue(shoe);

        var res = await request(app).get('/products/1');

        expect(res.text).not.toContain('password_hash');
        expect(res.text).not.toContain('salt_key');
      });
    });

    describe('Pantallas Proximamente de la tienda', function () {
      test.each([
        '/checkout',
        '/my/orders',
        '/my/orders/1/confirmation'
      ])('GET %s responde 200 con HTML', async function (path) {
        var res = await request(app).get(path);

        expect(res.status).toBe(200);
        expect(res.type).toBe('text/html');
        expect(res.text).toContain(es.store.comingSoon.title);
      });
    });