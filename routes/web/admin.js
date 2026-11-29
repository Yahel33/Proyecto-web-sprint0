var express = require('express');
var router = express.Router();
var { body } = require('express-validator');
var controller = require('../../controllers/web/admin');
var authenticate = require('../../middlewares/authenticate');
var { authorize } = require('../../middlewares/authorize');
var webLocals = require('../../middlewares/webLocals');
var productService = require('../../services/product.service');
var variantService = require('../../services/variant.service');

// producto existente y sku unico, ignorando la propia variante al editar
var variantValidators = [
  body('productId')
    .trim()
    .notEmpty().withMessage((value, { req }) => req.__('admin.variants.errors.product'))
    .bail()
    .custom(async (value, { req }) => {
      var id = Number(value);
      if (!Number.isInteger(id) || id <= 0 || !(await productService.findByPk(id))) {
        throw new Error(req.__('admin.variants.errors.product'));
      }
    }),
  body('sku')
    .trim()
    .notEmpty().withMessage((value, { req }) => req.__('admin.variants.errors.sku'))
    .bail()
    .custom(async (value, { req }) => {
      var existing = await variantService.findBySku(value);
      if (existing && String(existing.id) !== String(req.params.id || '')) {
        throw new Error(req.__('admin.variants.errors.skuTaken'));
      }
    }),
  body('size').trim().notEmpty().withMessage((value, { req }) => req.__('admin.variants.errors.size')),
  body('color').trim().notEmpty().withMessage((value, { req }) => req.__('admin.variants.errors.color'))
];

// toda el panel requiere sesion, refresca can()/user ya con el usuario autenticado
router.use(authenticate, webLocals);

// F7: dashboard
router.get(
  '/',
  authorize('products', 'read', 'any'),
  authorize('orders', 'read', 'any'),
  controller.dashboard
);


// F8 administracion de productos
router.get('/products', authorize('products', 'read', 'any'), controller.productsIndex);
router.get('/products/new', authorize('products', 'create', 'any'), controller.productsNew);
router.post('/products', authorize('products', 'create', 'any'), controller.productsCreate);
router.get('/products/:id/edit', authorize('products', 'update', 'any'), controller.productsEdit);
router.post('/products/:id', authorize('products', 'update', 'any'), controller.productsUpdate);
router.post('/products/:id/delete', authorize('products', 'delete', 'any'), controller.productsDelete);

// F9 administracion de variantes
router.get('/variants', authorize('variants', 'read', 'any'), controller.variantsIndex);
router.get('/variants/new', authorize('variants', 'create', 'any'), controller.variantsNew);
router.post('/variants', authorize('variants', 'create', 'any'), variantValidators, controller.variantsCreate);
router.get('/variants/:id/edit', authorize('variants', 'update', 'any'), controller.variantsEdit);
router.post('/variants/:id', authorize('variants', 'update', 'any'), variantValidators, controller.variantsUpdate);
router.post('/variants/:id/delete', authorize('variants', 'delete', 'any'), controller.variantsDelete);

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
