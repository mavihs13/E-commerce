import express from 'express';
import cors from 'cors';
import userRouter from './routes/userRoute.js';
import productRouter from './routes/productRoute.js';
import cartRouter from './routes/cartRoute.js';
import orderRouter from './routes/orderRoute.js';
import webhookRouter from './routes/webhookRoute.js';
import cronRouter from './routes/cronRoute.js';
import notificationRouter from './routes/notificationRoute.js';
import reviewRouter from './routes/reviewRoute.js';
import couponRouter from './routes/couponRoute.js';
import adminRouter from './routes/adminRoute.js';
import stylistRouter from './routes/stylistRoute.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

// Builds the Express app without connecting to anything, so tests can use it directly.
// Server.js loads the environment, connects to MongoDB and Cloudinary, then starts listening.

const app = express();

// middleware

// Payment webhooks need the raw request body to check signatures, so they come before express.json()
app.use('/api/webhook',webhookRouter)

app.use(express.json())

app.use(cors())

// apis endpoints

app.use('/api/user',userRouter)
app.use('/api/product',productRouter)
app.use('/api/cart',cartRouter)
app.use('/api/order',orderRouter)
app.use('/api/cron',cronRouter)
app.use('/api',notificationRouter)
app.use('/api/review',reviewRouter)
app.use('/api/coupon',couponRouter)
app.use('/api/admin',adminRouter)
app.use('/api/stylist',stylistRouter)

app.get('/', (req,res)=>{
    res.send("API WORKING")
})

app.use(notFound)
app.use(errorHandler)

export default app;
