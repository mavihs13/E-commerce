import express from 'express';
import { listProducts,addProduct,removeProduct,singleproduct } from '../controllers/productController.js';
import upload from '../middleware/multer.js';
import adminAuth from '../middleware/adminAuth.js';
import validate from '../middleware/validate.js';
import { addProductSchema, removeProductSchema, singleProductSchema } from '../validation/schemas.js';

const productRouter = express.Router();

const productImages = upload.fields([{name:'image1',maxCount:1},{name:'image2',maxCount:1},{name:'image3',maxCount:1},{name:'image4',maxCount:1}])

productRouter.post('/add',adminAuth,productImages,validate(addProductSchema),addProduct);
productRouter.post('/remove',adminAuth,validate(removeProductSchema),removeProduct);
productRouter.post('/single',validate(singleProductSchema),singleproduct)
productRouter.get('/list',listProducts)

export default productRouter;
