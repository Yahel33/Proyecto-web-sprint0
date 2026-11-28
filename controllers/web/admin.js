const createError = require('http-errors');
const productService = require('../../services/product.service');
const variantService = require('../../services/variant.service');
const { Product } = require('../../models/sql');

// placeholder para pantallas del panel sin dueno asignado todavia
function comingSoon(req, res) {
  res.render('admin/proximamente', {
    pageTitle: req.__('admin.comingSoon.title'),
    title: req.__('admin.comingSoon.title'),
    description: req.__('admin.comingSoon.description')
  });
}

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function readProduct(body) {
  return {
    name: String(body.name ?? '').trim(),
    brand: String(body.brand ?? '').trim(),
    category: String(body.category ?? ''),
    price: String(body.price ?? '').trim(),
    description: String(body.description ?? '').trim(),
    active: body.active === 'on'
  };
}

// valida los campos en el servidor
function validateProduct(values, req) {
  const errors = {};

  if (!values.name) {
    errors.name = req.__('admin.products.errors.name');
  }

  if (!Product.CATEGORIES.includes(values.category)) {
    errors.category = req.__('admin.products.errors.category');
  }

  const price = Number(values.price);
  if (values.price === '' || !Number.isFinite(price) || price < 0) {
    errors.price = req.__('admin.products.errors.price');
  }

  return errors;
}

function renderProductForm(req, res, status, data) {
  const titleKey = data.isNew
    ? 'admin.products.newTitle'
    : 'admin.products.editTitle';

  res.status(status).render('admin/products/form', {
    title: req.__(titleKey),
    pageTitle: req.__(titleKey),
    description: req.__('admin.products.description'),
    categories: Product.CATEGORIES,
    errors: {},
    ...data
  });
}

async function productsIndex(req, res, next) {
  try {
    const products = await productService.listAll();

    res.render('admin/products/index', {
      title: req.__('admin.products.title'),
      pageTitle: req.__('admin.products.heading'),
      description: req.__('admin.products.description'),
      products
    });
  } catch (err) {
    next(err);
  }
}

function productsNew(req, res) {
  renderProductForm(req, res, 200, {
    isNew: true,
    values: {
      name: '',
      brand: 'Stride-Co',
      category: 'Running',
      price: '',
      description: '',
      active: true
    }
  });
}

async function productsCreate(req, res, next) {
  try {
    const values = readProduct(req.body);
    const errors = validateProduct(values, req);

    if (Object.keys(errors).length) {
      return renderProductForm(req, res, 400, {
        isNew: true,
        values,
        errors
      });
    }

    await productService.create({
      ...values,
      price: Number(values.price)
    });

    res.flash('success', req.__('admin.products.created'));
    res.redirect('/admin/products');
  } catch (err) {
    next(err);
  }
}

async function productsEdit(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const product = id && await productService.findByPk(id);

    if (!product) return next(createError(404));

    renderProductForm(req, res, 200, {
      isNew: false,
      id,
      values: product
    });
  } catch (err) {
    next(err);
  }
}

async function productsUpdate(req, res, next) {
  try {
    const id = parseId(req.params.id);
    if (!id) return next(createError(404));

    const product = await productService.findByPk(id);
    if (!product) return next(createError(404));

    const values = readProduct(req.body);
    const errors = validateProduct(values, req);

    if (Object.keys(errors).length) {
      return renderProductForm(req, res, 400, {
        isNew: false,
        id,
        values,
        errors
      });
    }

    const updated = await productService.update(id, {
      ...values,
      price: Number(values.price)
    });

    if (!updated) return next(createError(404));

    res.flash('success', req.__('admin.products.updated'));
    res.redirect('/admin/products');
  } catch (err) {
    next(err);
  }
}

// evita eliminar productos con variantes asociadas
async function productsDelete(req, res, next) {
  try {
    const id = parseId(req.params.id);
    const product = id && await productService.findByPk(id);

    if (!product) return next(createError(404));

    const variants = await variantService.countByProduct(id);

    if (variants > 0) {
      res.flash('danger', req.__('admin.products.hasVariants'));
      return res.redirect('/admin/products');
    }

    await productService.destroy(id);

    res.flash('success', req.__('admin.products.deleted'));
    res.redirect('/admin/products');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  comingSoon,
  productsIndex,
  productsNew,
  productsCreate,
  productsEdit,
  productsUpdate,
  productsDelete
};