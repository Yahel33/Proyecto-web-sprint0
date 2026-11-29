jest.mock('../models/mongo', () => ({
  Order: { countDocuments: jest.fn() }
}));

jest.mock('../models/sql', () => ({
  User: { findAll: jest.fn() }
}));

const mongo = require('../models/mongo');
const orderService = require('../services/order.service');

const variant = { id: 11, productId: 1 };

const expectedQuery = {
  items: {
    $elemMatch: {
      $or: [
        { variantId: 11 },
        { variantId: null, productId: 1 }
      ]
    }
  }
};

describe('order.service.hasOrdersWithVariant', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('bloquea si un item del pedido tiene el mismo variantId', async () => {
    mongo.Order.countDocuments.mockResolvedValue(1);

    const blocked = await orderService.hasOrdersWithVariant(variant);

    expect(blocked).toBe(true);
    expect(mongo.Order.countDocuments).toHaveBeenCalledWith(expectedQuery);
  });

  test('no bloquea si el pedido solo incluye otra variante del mismo producto', async () => {
    mongo.Order.countDocuments.mockResolvedValue(0);

    const blocked = await orderService.hasOrdersWithVariant(variant);

    expect(blocked).toBe(false);
    expect(mongo.Order.countDocuments).toHaveBeenCalledWith(expectedQuery);
  });

  test('bloquea por producto cuando el item es antiguo y no tiene variantId', async () => {
    // la clausula { variantId: null, productId } de la consulta cubre este caso:
    // en Mongo, "variantId: null" tambien hace match si el campo no existe
    mongo.Order.countDocuments.mockResolvedValue(1);

    const blocked = await orderService.hasOrdersWithVariant(variant);

    expect(blocked).toBe(true);
    expect(mongo.Order.countDocuments).toHaveBeenCalledWith(expectedQuery);
  });
});
