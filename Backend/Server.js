import 'dotenv/config'
import mongoose from 'mongoose';
import connectDB from './config/mongodb.js';
import connectCloudinary from './config/cloudinary.js';
import app from './app.js';
import { LEGACY_SIZES_FILTER } from './scripts/migrate-sizes.js';

const port = process.env.PORT || 4004;

connectCloudinary();

connectDB().then(async ()=>{
    // Products saved before v2 show no sizes until they are converted
    const legacy = await mongoose.connection.collection('products').countDocuments(LEGACY_SIZES_FILTER)
    if (legacy > 0) {
        console.warn(`${legacy} product(s) still use the old sizes format. Run: npm run migrate:sizes`)
    }

    app.listen(port,()=>{
        console.log(`Server is running at port ${port}`);
    })
})
