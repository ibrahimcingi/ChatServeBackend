import mongoose from "mongoose";
import bcrypt from 'bcrypt'

const UserSchema=new mongoose.Schema({
  name:{
    type:String,
    required:true
  },
  email:{
    type:String,
    required:true,
    unique: true,
    match: [/.+\@.+\..+/, "Please enter a valid email address"],
  },
  password: {
    type: String,
    required: function() {
      return !this.googleId; 
    },
    minlength: [8, "Password must be at least 6 characters long"]
  },
  phone_number: {
    type: String,
    required: true,
    match: [/^\+?[1-9]\d{7,14}$/, "Geçerli bir telefon numarası girin"]
  },
  
  googleId: { type: String,required:false },
  
  createdAt: { type: Date, default: Date.now },

  tokenVersion: { type: Number, default: 0 },

  loginHistory: [
    {
      ip: String,
      city: String,
      country: String,
      browser: String,
      os: String,
      deviceType: String,
      loggedAt: { type: Date, default: Date.now }
    }
  ]
  
},{timestamps:true})

UserSchema.pre("save", async  function (next) {
  if (!this.isModified("password")) return next(); 
  this.password = await bcrypt.hash(String(this.password), 10);
  next();
});




export default mongoose.model("User", UserSchema);