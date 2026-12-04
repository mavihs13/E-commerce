import userModel from "../models/userModel.js";
import validator from "validator";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const createToken = (id)=>{
    return jwt.sign({id},process.env.JWT_SECRET,{expiresIn:'7d'})
}

//  routes forLogin User
const loginUser = async (req, res) => {
  try {
    const {email,password}=req.body;

    const user = await userModel.findOne({email})
    if(!user){
      return res.json({success:false , message:"User doesnot exist"})
    }

    const isMatch = await bcrypt.compare(password,user.password);
    
    if(isMatch){
      const token  = createToken(user._id);
      res.json({success:true,token})
    }else{
      res.json({success:false,message:"invalid credentails "})
    }



  } catch (error) {
    console.log(error);
    res.json({success:false,message:error.message})
  }
};

const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    //check user is already register on not
    const exist = await userModel.findOne({email});
    if (exist) {
      return res.json({ success: false, message: "User  already registers" });
    }

    // validating the email and strong password
    if (!validator.isEmail(email)) {
      return res.json({ success: false, message: "please enter valid email" });
    }
    if (password.length < 6) {
      return res.json({
        success: false,
        message: "please enter strong password",
      });
    }

    //Hashing user passwords
    const salt = await bcrypt.genSalt(10);
    const hashPassword = await bcrypt.hash(password, salt);


    const newUser = new userModel({
        name,
        email,
        password:hashPassword
    })
    const user = await newUser.save();

    const token = createToken(user._id);
    res.json({success:true , token})

  } catch (e) {
    console.log(e);
    res.json({success:false,message:e.message});
  }
};

const adminLogin = async (req, res) => {
  try {
    const {email,password} = req.body
    if(email===process.env.ADMIN_EMAIL && password===process.env.ADMIN_PASSWORD){
      const token = jwt.sign({role:'admin',email},process.env.JWT_SECRET,{expiresIn:'1d'})
      res.json({success:true,token})
    }else{
      res.json({success:false,message:"Invalid credentails"})
    }


  } catch (error) {
    console.log(error);
    res.json({success:false,message:error.message});
  }
};

export { loginUser, registerUser, adminLogin };
