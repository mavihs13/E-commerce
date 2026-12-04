import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import mongoose from 'mongoose';
import { corsOrigin } from './config/cors.js';
import { isProduction } from './config/env.js';
import { apiLimiter } from './middleware/rateLimits.js';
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

// Hosts such as Render put a proxy in front of the server. Trusting it gives req.ip the
// shopper's real address, which the rate limits count by. TRUST_PROXY is the number of
// proxies in front (default 1 in production, none otherwise).
const proxies = process.env.TRUST_PROXY ?? (isProduction() ? '1' : '0');
app.set('trust proxy', /^\d+$/.test(proxies) ? Number(proxies) : proxies);

// Security headers. The API only returns JSON, which the storefront and admin read from
// other addresses, so its responses may be used cross-origin.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Smaller responses, except the stylist's live stream, which has to arrive as it is written
app.use(compression({
    filter: (req, res) => !String(res.getHeader('Content-Type') || '').startsWith('text/event-stream') && compression.filter(req, res),
}));

// Only the storefront and admin (CORS_ORIGINS) may call the API from a browser
app.use(cors({ origin: corsOrigin, maxAge: 600 }));

// For the host's health checks: answers 503 while the database is unreachable
app.get('/health', (req, res) => {
    const database = mongoose.connection.readyState === 1;
    res.status(database ? 200 : 503).json({ status: database ? 'ok' : 'unavailable', database });
});

// Payment webhooks need the raw request body to check signatures, so they come before express.json().
// They aren't rate limited: the payment services retry, and their signatures are checked.
app.use('/api/webhook',webhookRouter)

app.use('/api', apiLimiter)

app.use(express.json({ limit: '100kb' }))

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
