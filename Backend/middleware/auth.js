import jwt from "jsonwebtoken";

// authFailed tells the store to drop its token so the user can log in again
const notAuthorized = (res, message = "Not Authorized. Login again.") =>
    res.json({ success: false, message, authFailed: true });

const authUser = async (req, res, next) => {
    const { token } = req.headers;

    if (!token) {
        return notAuthorized(res);
    }

    try {
        const token_decode = jwt.verify(token, process.env.JWT_SECRET);

        // Tokens issued before expiry was added have no "exp" and are no longer accepted
        if (!token_decode.id || !token_decode.exp) {
            return notAuthorized(res);
        }

        req.body.userId = token_decode.id;

        next();
    } catch (error) {
        console.log(error);
        notAuthorized(res, error.name === "TokenExpiredError" ? "Session expired. Login again." : error.message);
    }
};

export default authUser;
