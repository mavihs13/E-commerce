import jwt from "jsonwebtoken";
import userModel from "../models/userModel.js";

// authFailed tells the store to drop its token so the user can log in again
const notAuthorized = (res, message = "Not Authorized. Login again.") =>
    res.json({ success: false, message, authFailed: true });

// Checks a customer's login token. Returns { userId, user, exp } when it is good,
// or { message } saying why it isn't. Used by the HTTP routes and the live-updates socket.
export const checkUserToken = async (token) => {
    if (!token) return { message: "Not Authorized. Login again." };

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        return { message: error.name === "TokenExpiredError" ? "Session expired. Login again." : error.message };
    }

    // Tokens issued before expiry was added have no "exp" and are no longer accepted
    if (!decoded.id || !decoded.exp) return { message: "Not Authorized. Login again." };

    const user = await userModel.findById(decoded.id, { emailVerified: 1, sessionVersion: 1 });
    if (!user) return { message: "Not Authorized. Login again." };

    // A password change logs out every session started before it.
    // Tokens and accounts from before v2 have no version, which counts as 0.
    if ((decoded.sv ?? 0) !== (user.sessionVersion ?? 0)) {
        return { message: "Your password was changed. Login again." };
    }

    return { userId: decoded.id, user, exp: decoded.exp };
};

const authUser = async (req, res, next) => {
    try {
        const result = await checkUserToken(req.headers.token);
        if (!result.userId) return notAuthorized(res, result.message);

        req.userId = result.userId;
        req.user = result.user;

        next();
    } catch (error) {
        console.log(error);
        notAuthorized(res, error.message);
    }
};

// Checkout needs a confirmed email. Accounts from before v2 (no emailVerified value) pass.
export const requireVerifiedEmail = (req, res, next) => {
    if (req.user?.emailVerified === false) {
        return res.json({
            success: false,
            message: "Confirm your email to place orders. Check your inbox for the link.",
            needsVerification: true,
        });
    }
    next();
};

export default authUser;
