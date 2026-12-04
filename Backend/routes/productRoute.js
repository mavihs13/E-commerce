import express from 'express';
import { listProducts,addProduct,updateProduct,removeProduct,singleproduct,productFilters,boughtTogether } from '../controllers/productController.js';
import { productImages } from '../middleware/multer.js';
import adminAuth from '../middleware/adminAuth.js';
import validate from '../middleware/validate.js';
import {
    addProductSchema,
    updateProductSchema,
    removeProductSchema,
    singleProductSchema,
    listProductsQuerySchema,
    productIdSchema,
} from '../validation/schemas.js';

const productRouter = express.Router();

productRouter.post('/add',adminAuth,productImages,validate(addProductSchema),addProduct);
productRouter.post('/update',adminAuth,productImages,validate(updateProductSchema),updateProduct);
productRouter.post('/remove',adminAuth,validate(removeProductSchema),removeProduct);
productRouter.post('/single',validate(singleProductSchema),singleproduct)
productRouter.get('/list',validate(listProductsQuerySchema,'query'),listProducts)
productRouter.get('/filters',productFilters)
productRouter.get('/together',validate(productIdSchema,'query'),boughtTogether)

export default productRouter;
