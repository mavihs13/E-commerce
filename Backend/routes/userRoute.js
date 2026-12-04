import express from 'express';

import {
    loginUser,
    registerUser,
    adminLogin,
    forgotPassword,
    resetPassword,
    verifyEmail,
    resendVerification,
    changePassword,
} from '../controllers/userController.js'
import {
    getProfile,
    updateProfile,
    addAddress,
    updateAddress,
    removeAddress,
    setDefaultAddress,
    addToWishlist,
    removeFromWishlist,
} from '../controllers/accountController.js'
import authUser from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import {
    registerSchema,
    loginSchema,
    forgotPasswordSchema,
    resetPasswordSchema,
    verifyEmailSchema,
    changePasswordSchema,
    updateProfileSchema,
    addAddressSchema,
    updateAddressSchema,
    addressIdSchema,
    wishlistSchema,
} from '../validation/schemas.js';

const userRouter = express.Router();

userRouter.post('/register',validate(registerSchema),registerUser)
userRouter.post('/login',validate(loginSchema),loginUser)
userRouter.post('/admin',validate(loginSchema),adminLogin)

// Password reset and email confirmation links
userRouter.post('/forgot-password',validate(forgotPasswordSchema),forgotPassword)
userRouter.post('/reset-password',validate(resetPasswordSchema),resetPassword)
userRouter.post('/verify-email',validate(verifyEmailSchema),verifyEmail)
userRouter.post('/resend-verification',authUser,resendVerification)

// Signed-in customer's account
userRouter.post('/profile',authUser,getProfile)
userRouter.post('/profile/update',authUser,validate(updateProfileSchema),updateProfile)
userRouter.post('/change-password',authUser,validate(changePasswordSchema),changePassword)

userRouter.post('/address/add',authUser,validate(addAddressSchema),addAddress)
userRouter.post('/address/update',authUser,validate(updateAddressSchema),updateAddress)
userRouter.post('/address/remove',authUser,validate(addressIdSchema),removeAddress)
userRouter.post('/address/default',authUser,validate(addressIdSchema),setDefaultAddress)

userRouter.post('/wishlist/add',authUser,validate(wishlistSchema),addToWishlist)
userRouter.post('/wishlist/remove',authUser,validate(wishlistSchema),removeFromWishlist)

export default userRouter;
