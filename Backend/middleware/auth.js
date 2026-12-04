import jwt from "jsonwebtoken";
import userModel from "../models/userModel.js";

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

        const user = await userModel.findById(token_decode.id, { emailVerified: 1, sessionVersion: 1 });
        if (!user) {
            return notAuthorized(res);
        }
        // A password change logs out every session started before it.
        // Tokens and accounts from before v2 have no version, which counts as 0.
        if ((token_decode.sv ?? 0) !== (user.sessionVersion ?? 0)) {
            return notAuthorized(res, "Your password was changed. Login again.");
        }

        req.userId = token_decode.id;
        req.user = user;

        next();
    } catch (error) {
        console.log(error);
        notAuthorized(res, error.name === "TokenExpiredError" ? "Session expired. Login again." : error.message);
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
