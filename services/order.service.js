const { Order } = require('../models/mongo');
const { User } = require('../models/sql');

function lastStatus(order) {
  return order.statusHistory && order.statusHistory.length
    ? order.statusHistory[order.statusHistory.length - 1].status
    : null;
}

// centraliza el acceso a Order para que el dashboard no repita la consulta
module.exports = {
  count: () => Order.countDocuments(),

  // ultimos pedidos para el dashboard, con el nombre del cliente
  recent: async (limit = 5) => {
    const orders = await Order.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('customerId')
      .lean();

    // el nombre vive en el User de sql, customer solo guarda el userId
    const userIds = orders
      .map((order) => order.customerId && order.customerId.userId)
      .filter((id) => id !== undefined && id !== null);

    const users = userIds.length ? await User.findAll({ where: { id: userIds } }) : [];
    const usersById = new Map(users.map((user) => [user.id, user]));

    return orders.map((order) => {
      const customer = order.customerId;
      const user = customer && usersById.get(customer.userId);
      const customerName = user
        ? `${user.firstName} ${user.lastName}`.trim()
        : (customer && customer.email) || '';

      return {
        id: String(order._id),
        total: order.totals ? order.totals.total : 0,
        status: lastStatus(order),
        createdAt: order.createdAt,
        customerName
      };
    });
  },

  // bloquea por variantId; los items antiguos sin variantId se revisan por productId
  hasOrdersWithVariant: async (variant) => {
    const count = await Order.countDocuments({
      items: {
        $elemMatch: {
          $or: [
            { variantId: variant.id },
            { variantId: null, productId: variant.productId }
          ]
        }
      }
    });
    return count > 0;
  },

  // statusHistory nunca se reemplaza: un cambio de estado siempre se agrega con $push
  // y se ignora cualquier statusHistory que venga en el body
  update: (id, body, userId) => {
    const rest = { ...body };
    delete rest.statusHistory;
    delete rest.status;
    delete rest.note;

    const update = {};
    if (Object.keys(rest).length) update.$set = rest;
    if (body.status) {
      update.$push = {
        statusHistory: { status: body.status, changedById: userId, changedAt: new Date(), note: body.note }
      };
    }

    return Order.findByIdAndUpdate(id, update, { new: true, runValidators: true });
  }
};
