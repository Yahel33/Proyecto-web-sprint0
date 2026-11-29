jest.mock('../models/sql', () => ({
  ProductVariant: { create: jest.fn() },
  sequelize: { transaction: jest.fn() }
}));

jest.mock('../services/inventory.service', () => ({
  create: jest.fn()
}));

const sql = require('../models/sql');
const inventoryService = require('../services/inventory.service');
const variantService = require('../services/variant.service');

const FAKE_TRANSACTION = { id: 'fake-transaction' };

describe('variant.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sql.sequelize.transaction.mockImplementation((callback) => callback(FAKE_TRANSACTION));
  });

  test('createWithInventory crea la variante y su inventario en cero con la misma transaccion', async () => {
    sql.ProductVariant.create.mockResolvedValue({ id: 42 });
    inventoryService.create.mockResolvedValue({});

    const data = { productId: 1, sku: 'SKU-1', size: '26', color: 'Negro' };
    const result = await variantService.createWithInventory(data);

    expect(sql.ProductVariant.create).toHaveBeenCalledWith(data, { transaction: FAKE_TRANSACTION });
    expect(inventoryService.create).toHaveBeenCalledWith(
      { variantId: 42, stock: 0, reserved: 0 },
      { transaction: FAKE_TRANSACTION }
    );
    expect(result).toEqual({ id: 42 });
  });

  test('destroyWithInventory elimina el inventario y la variante con la misma transaccion', async () => {
    const inventoryDestroy = jest.fn().mockResolvedValue(undefined);
    const variantDestroy = jest.fn().mockResolvedValue(undefined);

    await variantService.destroyWithInventory({ destroy: variantDestroy }, { destroy: inventoryDestroy });

    expect(inventoryDestroy).toHaveBeenCalledWith({ transaction: FAKE_TRANSACTION });
    expect(variantDestroy).toHaveBeenCalledWith({ transaction: FAKE_TRANSACTION });
  });

  test('destroyWithInventory sin inventario solo elimina la variante', async () => {
    const variantDestroy = jest.fn().mockResolvedValue(undefined);

    await variantService.destroyWithInventory({ destroy: variantDestroy }, null);

    expect(variantDestroy).toHaveBeenCalledWith({ transaction: FAKE_TRANSACTION });
  });
});
