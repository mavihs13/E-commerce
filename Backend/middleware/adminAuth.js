import jwt from 'jsonwebtoken'

// authFailed tells the admin panel to drop its token and show the login screen
const notAuthorized = (res, message = "Not Authorized, Login Again") =>
    res.json({success:false,message,authFailed:true})

const adminAuth = async(req,res,next)=>{
    try {
        const {token} = req.headers

        if(!token){
            return notAuthorized(res)
        }

        const token_decoder = jwt.verify(token,process.env.JWT_SECRET)

        if(token_decoder.role !== 'admin' || token_decoder.email !== process.env.ADMIN_EMAIL){
            return notAuthorized(res)
        }
        next()

    } catch (error) {
        console.log(error);
        notAuthorized(res, error.name === 'TokenExpiredError' ? "Session expired, Login Again" : error.message)
    }
}

export default adminAuth
