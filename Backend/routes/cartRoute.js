import express from 'express'
import { addToCart, getUserCart ,updateCart, mergeCart} from '../controllers/cartController.js'
import authUser from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { cartAddSchema, cartUpdateSchema, cartMergeSchema } from '../validation/schemas.js';

const cartRouter = express.Router();

cartRouter.post('/get',authUser,getUserCart)
cartRouter.post('/add',authUser,validate(cartAddSchema),addToCart)
cartRouter.post('/update',authUser,validate(cartUpdateSchema),updateCart)
cartRouter.post('/merge',authUser,validate(cartMergeSchema),mergeCart)

export default cartRouter
