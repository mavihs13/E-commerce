import userModel from "../models/userModel.js";
import bcrypt from "bcrypt";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { createOneTimeToken, hashToken, HOUR } from "../utils/tokens.js";
import { sendPasswordResetEmail, sendVerificationEmail } from "../utils/email.js";

const RESET_LIFETIME = HOUR;
const VERIFY_LIFETIME = 24 * HOUR;
// Another reset or verification email can be asked for after this long
const RESEND_WAIT = 60 * 1000;

// sv is the account's session version; see sessionVersion in userModel
const createToken = (user)=>{
    return jwt.sign({id:user._id, sv:user.sessionVersion ?? 0},process.env.JWT_SECRET,{expiresIn:'7d'})
}

const hashPassword = async (password) => bcrypt.hash(password, await bcrypt.genSalt(10));

// Emails are matched ignoring capitals: accounts made before v2 may have stored them mixed case
const findByEmail = (email) => userModel.findOne({ email }).collation({ locale: "en", strength: 2 });

// True if a link with this expiry time was sent less than RESEND_WAIT ago
const sentRecently = (expires, lifetime) => expires && expires.getTime() - Date.now() > lifetime - RESEND_WAIT;

// Gives the user a new email verification link and emails it.
// A failed email is logged, not reported: the user can ask for another from their profile.
const startEmailVerification = async (user) => {
    const { token, hash } = createOneTimeToken();
    user.emailVerified = false;
    user.emailVerifyToken = hash;
    user.emailVerifyExpires = new Date(Date.now() + VERIFY_LIFETIME);
    await user.save();
    try {
        await sendVerificationEmail(user, token);
    } catch (error) {
        console.log(error);
    }
};

//  routes forLogin User
const loginUser = async (req, res) => {
  try {
    const {email,password}=req.body;

    const user = await findByEmail(email)
    if(!user){
      return res.json({success:false , message:"User doesnot exist"})
    }

    const isMatch = await bcrypt.compare(password,user.password);

    if(isMatch){
      const token  = createToken(user);
      res.json({success:true,token})
    }else{
      res.json({success:false,message:"invalid credentails "})
    }



  } catch (error) {
    console.log(error);
    res.json({success:false,message:error.message})
  }
};

// Email and password length are checked by registerSchema
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    //check user is already register on not
    const exist = await findByEmail(email);
    if (exist) {
      return res.json({ success: false, message: "User  already registers" });
    }

    const user = new userModel({
        name,
        email,
        password: await hashPassword(password),
    })
    await startEmailVerification(user);

    const token = createToken(user);
    res.json({success:true , token})

  } catch (e) {
    console.log(e);
    res.json({success:false,message:e.message});
  }
};

// Compares in constant time, so response times don't give away how much of a guess was right
const sameText = (a, b) =>
  crypto.timingSafeEqual(
    crypto.createHash("sha256").update(String(a)).digest(),
    crypto.createHash("sha256").update(String(b)).digest(),
  );

const adminLogin = async (req, res) => {
  try {
    const {email,password} = req.body
    // Both are checked every time, so a right email with a wrong password takes no longer
    const emailMatches = sameText(email, process.env.ADMIN_EMAIL)
    const passwordMatches = sameText(password, process.env.ADMIN_PASSWORD)
    if(emailMatches && passwordMatches){
      const token = jwt.sign({role:'admin',email},process.env.JWT_SECRET,{expiresIn:'12h'})
      res.json({success:true,token})
    }else{
      res.json({success:false,message:"Invalid credentails"})
    }


  } catch (error) {
    console.log(error);
    res.json({success:false,message:error.message});
  }
};

// The answer is the same whether or not the email has an account,
// so this can't be used to find out who shops here
const FORGOT_REPLY = "If that email has an account, a link to reset the password is on its way. It expires in 1 hour.";

const forgotPassword = async (req, res) => {
    try {
        const user = await findByEmail(req.body.email);
        if (user && !sentRecently(user.passwordResetExpires, RESET_LIFETIME)) {
            const { token, hash } = createOneTimeToken();
            user.passwordResetToken = hash;
            user.passwordResetExpires = new Date(Date.now() + RESET_LIFETIME);
            await user.save();
            try {
                await sendPasswordResetEmail(user, token);
            } catch (error) {
                console.log(error);
            }
        }
        res.json({ success: true, message: FORGOT_REPLY });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

// Sets a new password from a reset link, logs out every other session and logs this one in
const resetPassword = async (req, res) => {
    try {
        const { token, password } = req.body;
        const user = await userModel.findOne({
            passwordResetToken: hashToken(token),
            passwordResetExpires: { $gt: new Date() },
        });
        if (!user) {
            return res.json({
                success: false,
                message: "This reset link is invalid or has expired. Ask for a new one.",
                invalidLink: true,
            });
        }

        user.password = await hashPassword(password);
        user.sessionVersion = (user.sessionVersion ?? 0) + 1;
        user.passwordResetToken = undefined;
        user.passwordResetExpires = undefined;
        // The link arrived by email, so the address is confirmed too
        if (user.emailVerified === false) {
            user.emailVerified = true;
            user.emailVerifyToken = undefined;
            user.emailVerifyExpires = undefined;
        }
        await user.save();

        res.json({ success: true, message: "Password changed. You're logged in.", token: createToken(user) });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

// Works without logging in, since the link may be opened on another device
const verifyEmail = async (req, res) => {
    try {
        const user = await userModel.findOneAndUpdate(
            { emailVerifyToken: hashToken(req.body.token), emailVerifyExpires: { $gt: new Date() } },
            { $set: { emailVerified: true }, $unset: { emailVerifyToken: 1, emailVerifyExpires: 1 } },
        );
        if (!user) {
            return res.json({
                success: false,
                message: "This link is invalid or has expired. Log in and ask for a new one from your profile.",
            });
        }
        res.json({ success: true, message: "Email confirmed. Thank you!" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

const resendVerification = async (req, res) => {
    try {
        const user = await userModel.findById(req.userId);
        if (user.emailVerified !== false) {
            return res.json({ success: true, message: "Your email is already confirmed." });
        }
        if (sentRecently(user.emailVerifyExpires, VERIFY_LIFETIME)) {
            return res.json({ success: false, message: "We just sent a link. Wait a minute before asking for another." });
        }
        await startEmailVerification(user);
        res.json({ success: true, message: `We sent a new link to ${user.email}.` });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

// Returns a new token for this session; every other session is logged out
const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const user = await userModel.findById(req.userId);
        if (!(await bcrypt.compare(currentPassword, user.password))) {
            return res.json({ success: false, message: "Your current password is wrong" });
        }
        user.password = await hashPassword(newPassword);
        user.sessionVersion = (user.sessionVersion ?? 0) + 1;
        await user.save();
        res.json({ success: true, message: "Password changed", token: createToken(user) });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.message });
    }
};

export {
    loginUser,
    registerUser,
    adminLogin,
    forgotPassword,
    resetPassword,
    verifyEmail,
    resendVerification,
    changePassword,
};
