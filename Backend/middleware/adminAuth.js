import jwt from 'jsonwebtoken'

// authFailed tells the admin panel to drop its token and show the login screen
const notAuthorized = (res, message = "Not Authorized, Login Again") =>
    res.json({success:false,message,authFailed:true})

// Checks the admin's login token. Returns { exp } when it is good, or { message } saying
// why it isn't. Used by the HTTP routes and the live-updates socket.
export const checkAdminToken = (token) => {
    if (!token) return { message: "Not Authorized, Login Again" }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET)
        if (decoded.role !== 'admin' || decoded.email !== process.env.ADMIN_EMAIL) {
            return { message: "Not Authorized, Login Again" }
        }
        return { admin: true, exp: decoded.exp }
    } catch (error) {
        return { message: error.name === 'TokenExpiredError' ? "Session expired, Login Again" : error.message }
    }
}

const adminAuth = async(req,res,next)=>{
    const result = checkAdminToken(req.headers.token)
    if (!result.admin) return notAuthorized(res, result.message)
    next()
}

export default adminAuth
