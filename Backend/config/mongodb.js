import mongoose from "mongoose";

// Connects to the store's database. MONGODB_URL is the connection string without a database
// name (query options such as ?retryWrites=true are fine); the database is "e-commerce"
// unless MONGODB_DB names another.
const connectDB = async () => {
    mongoose.connection.on("connected", () => console.log("DB connected"));
    mongoose.connection.on("disconnected", () => console.warn("DB disconnected"));
    mongoose.connection.on("error", (error) => console.error("DB error:", error.message));

    await mongoose.connect(process.env.MONGODB_URL, {
        dbName: process.env.MONGODB_DB || "e-commerce",
        // Give up on a request after 10 seconds instead of waiting 30 when the database is down
        serverSelectionTimeoutMS: 10000,
    });
};

export default connectDB;
