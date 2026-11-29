var express = require('express');
var router = express.Router();
var controller = require('../../controllers/web/admin');
var authenticate = require('../../middlewares/authenticate');
var { authorize } = require('../../middlewares/authorize');
var webLocals = require('../../middlewares/webLocals');

// toda el panel requiere sesion, refresca can()/user ya con el usuario autenticado
router.use(authenticate, webLocals);

// F7: dashboard
router.get(
  '/',
  authorize('products', 'read', 'any'),
  authorize('orders', 'read', 'any'),
  controller.comingSoon
);


// F8 administracion de productos
router.get('/products', authorize('products', 'read', 'any'), controller.productsIndex);
router.get('/products/new', authorize('products', 'create', 'any'), controller.productsNew);
router.post('/products', authorize('products', 'create', 'any'), controller.productsCreate);
router.get('/products/:id/edit', authorize('products', 'update', 'any'), controller.productsEdit);
router.post('/products/:id', authorize('products', 'update', 'any'), controller.productsUpdate);
router.post('/products/:id/delete', authorize('products', 'delete', 'any'), controller.productsDelete);

// pantallas pendientes
router.get('/variants', authorize('variants', 'read', 'any'), controller.comingSoon);

// F10 inventario
router.get('/inventory', authorize('inventory', 'read', 'any'), controller.inventoryIndex);
router.post('/inventory/:variantId', authorize('inventory', 'update', 'any'), controller.inventoryUpdate);
// pantallas pendientes
router.get('/orders', authorize('orders', 'read', 'any'), controller.comingSoon);
router.get('/customers', authorize('customers', 'read', 'any'), controller.comingSoon);
router.get('/users', authorize('users', 'read', 'any'), controller.comingSoon);

// F14: roles y permisos
router.get('/roles', authorize('roles', 'read', 'any'), controller.comingSoon);

module.exports = router;
