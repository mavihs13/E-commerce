import express from 'express';

import {loginUser,registerUser,adminLogin} from '../controllers/userController.js'
import validate from '../middleware/validate.js';
import { registerSchema, loginSchema } from '../validation/schemas.js';

const userRouter = express.Router();

userRouter.post('/register',validate(registerSchema),registerUser)
userRouter.post('/login',validate(loginSchema),loginUser)
userRouter.post('/admin',validate(loginSchema),adminLogin)

export default userRouter;
