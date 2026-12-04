import fs from "fs";
import multer from "multer";

// Files are written to the system temp folder, uploaded to Cloudinary, then deleted
// (see productImages below)
const storage = multer.diskStorage({})

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024, files: 4 },
    fileFilter: (req, file, callback) => {
        if (!file.mimetype.startsWith("image/")) {
            const error = new Error("Only image files can be uploaded");
            error.status = 400;
            return callback(error);
        }
        callback(null, true);
    },
})

// Deletes the request's temp files once the response has gone out
const removeTempFiles = (req, res, next) => {
    res.once("close", () => {
        Object.values(req.files || {})
            .flat()
            .forEach((file) => fs.unlink(file.path, () => {}));
    });
    next();
};

// Up to four product images, sent as image1..image4
export const productImages = [
    removeTempFiles,
    upload.fields([
        { name: "image1", maxCount: 1 },
        { name: "image2", maxCount: 1 },
        { name: "image3", maxCount: 1 },
        { name: "image4", maxCount: 1 },
    ]),
];

export default upload
