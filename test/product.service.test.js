jest.mock('../models/sql', () => ({
  Product: { findOne: jest.fn() }
}));

const { Product } = require('../models/sql');
const productService = require('../services/product.service');

describe('product.service.findActiveDetail', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('consulta el producto con active: true, para que uno inactivo responda 404', async () => {
    Product.findOne.mockResolvedValue({ id: 5, name: 'Stride Runner X', active: true });

    await productService.findActiveDetail(5);

    expect(Product.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 5, active: true }
      })
    );
  });

  test('devuelve null si el producto esta inactivo o no existe', async () => {
    Product.findOne.mockResolvedValue(null);

    const result = await productService.findActiveDetail(999);

    expect(result).toBeNull();
  });
});
