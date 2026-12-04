// Responses keep the { success, message } shape the React apps read.

export const notFound = (req, res) => {
    res.status(404).json({ success: false, message: `Not found: ${req.method} ${req.originalUrl}` });
};

// Catches errors no controller handled: malformed JSON bodies, upload errors, and
// anything thrown or rejected inside a route (Express 5 forwards rejected promises here).
// eslint-disable-next-line no-unused-vars -- Express needs all four arguments to treat this as an error handler
export const errorHandler = (err, req, res, next) => {
    let status = err.status || err.statusCode || 500;
    if (err.name === "MulterError") status = 400;

    if (status >= 500) console.error(err);

    res.status(status).json({
        success: false,
        message: status >= 500 ? "Something went wrong" : err.message,
    });
};
