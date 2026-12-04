import 'dotenv/config'
import connectDB from './config/mongodb.js';
import connectCloudinary from './config/cloudinary.js';
import app from './app.js';

const port = process.env.PORT || 4004;

connectCloudinary();

connectDB().then(()=>{
    app.listen(port,()=>{
        console.log(`Server is running at port ${port}`);
    })
})
