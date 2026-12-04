import 'dotenv/config'
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import connectDB from './config/mongodb.js';
import connectCloudinary from './config/cloudinary.js';
import app from './app.js';
import { LEGACY_SIZES_FILTER } from './scripts/migrate-sizes.js';
import { expireUnpaidOrders } from './services/orderService.js';
import { attachRealtime } from './services/realtime.js';

const port = process.env.PORT || 4004;

connectCloudinary();

connectDB().then(async ()=>{
    // Products saved before v2 show no sizes until they are converted
    const legacy = await mongoose.connection.collection('products').countDocuments(LEGACY_SIZES_FILTER)
    if (legacy > 0) {
        console.warn(`${legacy} product(s) still use the old sizes format. Run: npm run migrate:sizes`)
    }

    // Live updates (Socket.io) share the API's port
    const server = createServer(app)
    attachRealtime(server)
    server.listen(port,()=>{
        console.log(`Server is running at port ${port}`);
    })

    // Every 5 minutes, remove online orders left unpaid for 30 minutes and return their stock.
    // On hosts that don't keep the server running (Vercel), use /api/cron/expire-orders instead.
    if (!process.env.VERCEL) {
        const expire = () => expireUnpaidOrders()
            .then((result) => { if (result.removed || result.paid) console.log('Unpaid orders checked:', result) })
            .catch((error) => console.log('Unpaid order cleanup failed:', error))
        setInterval(expire, 5 * 60 * 1000).unref()
        expire()
    }
})
