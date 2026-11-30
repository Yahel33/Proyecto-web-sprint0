jest.mock('../models/mongo', () => ({
  Order: { countDocuments: jest.fn(), findByIdAndUpdate: jest.fn() }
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

describe('order.service.update', function () {
  beforeEach(function () {
    jest.clearAllMocks();
  });

  test('un cambio de estado se agrega con $push y queda fuera del $set', async function () {
    mongo.Order.findByIdAndUpdate.mockResolvedValue({ _id: '1' });

    await orderService.update('1', { paymentMethod: 'TRANSFER', status: 'PAID', note: 'listo' }, 7);

    expect(mongo.Order.findByIdAndUpdate).toHaveBeenCalledWith('1', {
      $set: { paymentMethod: 'TRANSFER' },
      $push: {
        statusHistory: {
          status: 'PAID',
          changedById: 7,
          changedAt: expect.any(Date),
          note: 'listo'
        }
      }
    }, { new: true, runValidators: true });
  });

  test('sin status en el body no agrega $push', async function () {
    mongo.Order.findByIdAndUpdate.mockResolvedValue({ _id: '1' });

    await orderService.update('1', { paymentMethod: 'CARD' }, 7);

    expect(mongo.Order.findByIdAndUpdate).toHaveBeenCalledWith('1', {
      $set: { paymentMethod: 'CARD' }
    }, { new: true, runValidators: true });
  });

  test('ignora el statusHistory que venga en el body', async function () {
    mongo.Order.findByIdAndUpdate.mockResolvedValue({ _id: '1' });

    await orderService.update('1', {
      status: 'SHIPPED',
      statusHistory: [{ status: 'CANCELLED', changedById: 999 }]
    }, 7);

    var call = mongo.Order.findByIdAndUpdate.mock.calls[0][1];
    expect(call.$set).toBeUndefined();
    expect(call.$push.statusHistory.status).toBe('SHIPPED');
    expect(call.$push.statusHistory.changedById).toBe(7);
  });

  test('dos cambios de estado seguidos dejan las entradas anteriores mas las nuevas', async function () {
    var fakeDoc = { _id: '1', statusHistory: [{ status: 'PENDING', changedById: 1 }] };

    mongo.Order.findByIdAndUpdate.mockImplementation(async function (id, update) {
      if (update.$push && update.$push.statusHistory) {
        fakeDoc.statusHistory = fakeDoc.statusHistory.concat([update.$push.statusHistory]);
      }
      if (update.$set) Object.assign(fakeDoc, update.$set);
      return fakeDoc;
    });

    await orderService.update('1', { status: 'PAID' }, 7);
    await orderService.update('1', { status: 'SHIPPED' }, 7);

    expect(fakeDoc.statusHistory.map(function (entry) { return entry.status; }))
      .toEqual(['PENDING', 'PAID', 'SHIPPED']);
  });

  test('mandar statusHistory en el body no borra el historial existente', async function () {
    var fakeDoc = { _id: '1', statusHistory: [{ status: 'PENDING', changedById: 1 }] };

    mongo.Order.findByIdAndUpdate.mockImplementation(async function (id, update) {
      if (update.$push && update.$push.statusHistory) {
        fakeDoc.statusHistory = fakeDoc.statusHistory.concat([update.$push.statusHistory]);
      }
      if (update.$set) Object.assign(fakeDoc, update.$set);
      return fakeDoc;
    });

    await orderService.update('1', { status: 'PAID', statusHistory: [] }, 7);

    expect(fakeDoc.statusHistory).toHaveLength(2);
    expect(fakeDoc.statusHistory[0].status).toBe('PENDING');
    expect(fakeDoc.statusHistory[1].status).toBe('PAID');
  });
});
