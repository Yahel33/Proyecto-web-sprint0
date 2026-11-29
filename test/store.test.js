jest.mock('../models/sql', () => ({
      User: { findByPk: jest.fn() },
      Role: { findByPk: jest.fn() },
      Product: { CATEGORIES: ['Running', 'Urbanos', 'Training'] }
    }));
    jest.mock('../models/mongo', () => ({}));
    jest.mock('../services/product.service');

    var request = require('supertest');
    var app = require('../app');
    var productService = require('../services/product.service');
    var es = require('../locales/es.json');
    var en = require('../locales/en.json');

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