import UserSchema from "../models/UserSchema.js"
import jwt from 'jsonwebtoken'
import express from 'express'
import bcrypt from 'bcrypt'
import dotenv from 'dotenv'
import transporter from "../config/nodeMailer.js"
import rateLimit from 'express-rate-limit';
//import { AuthMiddleWare } from "./middleware.js"
import {UAParser} from "ua-parser-js";
import redisClient from "../redis/redisClient.js"
import passport from "passport";
import "../google/passport.js";
import e from "cors"


dotenv.config()

export const AuthRouter=express.Router()

const authLimiter = rateLimit({
  windowMs: 15*60*1000,
  max: 5,
  handler: function (req, res) {
    return res.status(429).json({
      success: false,
      message: 'Çok fazla deneme yaptınız.Lütfen biraz bekleyin.',
    });
  }
});

const ResetCodeLimiter = rateLimit({
  windowMs: 15*60*1000,
  max: 5,
  handler: function (req, res) {
    return res.status(429).json({
      success: false,
      message: 'Çok fazla deneme yaptınız.Lütfen biraz bekleyin.',
    });
  }
});



AuthRouter.post('/login',authLimiter,async (req,res)=>{
  let clientIp = req.headers['x-forwarded-for']?.split(',')[0].trim()
               || req.socket.remoteAddress
               || "";

  // IPv6 localhost'u IPv4'e çevir
  if (clientIp === '::1') clientIp = '127.0.0.1';

  // ---- DEVICE + LOCATION INFO ----
  const userAgent = req.headers["user-agent"];
  const parser = new UAParser(userAgent);
  let deviceInfo = parser.getResult(); // hep bir değer olsun

  let city = null;
  let country = null;

  if (!clientIp.startsWith("127.")) {
    try {
      const geoRes = await fetch(`http://ip-api.com/json/${clientIp}`);
      const geo = await geoRes.json();

      city = geo.city || null;
      country = geo.country || null;
    } catch (err) {
      console.log("Geo lookup failed:", err.message);
    }
  }
  //LOGIN PART

  try {
    const { email, password, rememberMe } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'email is required' });
    }

    const user = await UserSchema.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'invalid email' });
    }

    const isMatch = await bcrypt.compare(String(password), String(user.password));
    if (!isMatch) {
      return res.status(401).json({ message: 'invalid password' });
    }

    const expiresIn = rememberMe ? '7d' : '1h';
    const cookieAge = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 60 * 60 * 1000;

    const token = jwt.sign(
      { id: user._id, tokenVersion: user.tokenVersion },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
      maxAge: cookieAge
    });

    user.loginHistory.push({
      ip: clientIp,
      city,
      country,
      browser: deviceInfo.browser.name,
      os: deviceInfo.os.name,
      deviceType: deviceInfo.device.type || "desktop",
      loggedAt: new Date()
    });

    await redisClient.del(`users:${user._id}`);

    await user.save();

    return res.status(200).json({ message: 'successful login', token, user });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'internal server error' });
  }
})


AuthRouter.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"],prompt: "select_account" })
);

// Callback route
AuthRouter.get(
  "/google/callback",
  passport.authenticate("google", { session: false }),
  async (req, res) => {
    const { user, token } = req.user;

    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
    const clientIp = ip.split(',')[0].trim();
    const userAgent = req.headers["user-agent"];

    const parser = new UAParser(userAgent);
    const deviceInfo = parser.getResult();

    let city = null, country = null;

    try {
      const geoRes = await fetch(`https://ipapi.co/${clientIp}/json/`);
      const geo = await geoRes.json();
      city = geo.city;
      country = geo.country_name;
    } catch (err) {
      console.log("Geo lookup failed:", err.message);
    }

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production', // https only
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict', // cross-site ise none
      maxAge: 7*24*60*60*1000
    });

    user.loginHistory.push({
      clientIp,
      city,
      country,
      browser: deviceInfo.browser.name,
      os: deviceInfo.os.name,
      deviceType: deviceInfo.device.type || "desktop",
      loggedAt: new Date()
    });

    await redisClient.del(`users:${user._id}`);

    await user.save()
    
    res.redirect('http://localhost:5173/Dashboard')
    
  }
);

AuthRouter.post('/sendResetPasswordCode',ResetCodeLimiter,async (req,res)=>{
  const {email}=req.body

  if(!email){
    return res.status(400).json({
      success:'false',
      message:'missing credentials'
    })
  }

  await redisClient.del(`resetPassword:${email}`);

  const OTP = String(Math.floor(100000 + Math.random() * 900000));

  const bcryptedOTP =await bcrypt.hash(String(OTP), 10);

  await redisClient.setEx(`resetPassword:${email}`,300,bcryptedOTP)

  const emailOptions = {
    from: process.env.SENDER_EMAIL,
    to: email,
    subject: "🔐 Şifre Sıfırlama Kodu - ChatConnect",
    text: `Şifrenizi sıfırlamak için kullanacağınız kod: ${OTP}. Bu kod 5 dakika geçerlidir. Eğer bu işlemi siz yapmadıysanız, lütfen bu e-postayı görmezden gelin.`,
    html: `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Şifre Sıfırlama</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a;">
        <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #0f172a;">
          <tr>
            <td align="center" style="padding: 40px 20px;">
              <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse; background: linear-gradient(135deg, #1e293b 0%, #312e81 100%); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);">
                
                <!-- Header -->
                <tr>
                  <td style="padding: 40px 40px 30px; text-align: center; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%);">
                    <div style="display: inline-block; background: rgba(255, 255, 255, 0.2); padding: 15px; border-radius: 12px; margin-bottom: 20px;">
                      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                      </svg>
                    </div>
                    <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 700; text-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);">
                      ChatConnect
                    </h1>
                  </td>
                </tr>

                <!-- Main Content -->
                <tr>
                  <td style="padding: 40px 40px 30px;">
                    <div style="text-align: center; margin-bottom: 30px;">
                      <div style="display: inline-block; background: rgba(239, 68, 68, 0.2); padding: 15px; border-radius: 50%; margin-bottom: 20px;">
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="10"/>
                          <line x1="12" y1="8" x2="12" y2="12"/>
                          <line x1="12" y1="16" x2="12.01" y2="16"/>
                        </svg>
                      </div>
                    </div>

                    <h2 style="margin: 0 0 20px; color: #ffffff; font-size: 24px; font-weight: 700; text-align: center;">
                      Şifre Sıfırlama Talebi
                    </h2>
                    
                    <p style="margin: 0 0 25px; color: #e2e8f0; font-size: 16px; line-height: 1.6; text-align: center;">
                      Hesabınız için şifre sıfırlama talebinde bulunuldu. Şifrenizi sıfırlamak için aşağıdaki kodu kullanın:
                    </p>

                    <!-- OTP Code Box -->
                    <table role="presentation" style="width: 100%; border-collapse: collapse; margin: 30px 0;">
                      <tr>
                        <td align="center">
                          <div style="background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); border-radius: 12px; padding: 35px 30px; display: inline-block; box-shadow: 0 10px 30px rgba(168, 85, 247, 0.3);">
                            <p style="margin: 0 0 10px; color: rgba(255, 255, 255, 0.8); font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">
                              Doğrulama Kodu
                            </p>
                            <p style="margin: 0; color: #ffffff; font-size: 48px; font-weight: 700; letter-spacing: 10px; font-family: 'Courier New', monospace;">
                              ${OTP}
                            </p>
                          </div>
                        </td>
                      </tr>
                    </table>

                    <!-- Time Warning -->
                    <table role="presentation" style="width: 100%; border-collapse: collapse; background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.3); border-radius: 12px; margin: 25px 0;">
                      <tr>
                        <td style="padding: 15px;">
                          <div style="display: flex; align-items: center;">
                            <div style="margin-right: 12px;">
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="12" cy="12" r="10"/>
                                <polyline points="12 6 12 12 16 14"/>
                              </svg>
                            </div>
                            <div>
                              <p style="margin: 0; color: #fbbf24; font-size: 14px; line-height: 1.5;">
                                <strong>Bu kod 5 dakika geçerlidir.</strong> Süre dolmadan şifrenizi sıfırlayın.
                              </p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    </table>

                    <p style="margin: 20px 0 0; color: #cbd5e1; font-size: 15px; line-height: 1.6; text-align: center;">
                      Kodu girdikten sonra yeni bir şifre belirleyebileceksiniz.
                    </p>
                  </td>
                </tr>

                <!-- Security Warning -->
                <tr>
                  <td style="padding: 30px 40px; background: rgba(239, 68, 68, 0.1); border-top: 1px solid rgba(239, 68, 68, 0.3);">
                    <table role="presentation" style="width: 100%; border-collapse: collapse;">
                      <tr>
                        <td style="vertical-align: top; padding-right: 15px;" width="40">
                          <div style="width: 40px; height: 40px; background: rgba(239, 68, 68, 0.2); border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                              <line x1="12" y1="9" x2="12" y2="13"/>
                              <line x1="12" y1="17" x2="12.01" y2="17"/>
                            </svg>
                          </div>
                        </td>
                        <td style="vertical-align: top;">
                          <h4 style="margin: 0 0 8px; color: #fca5a5; font-size: 16px; font-weight: 600;">Güvenlik Uyarısı</h4>
                          <p style="margin: 0; color: #fca5a5; font-size: 14px; line-height: 1.6;">
                            <strong>Bu işlemi siz yapmadıysanız:</strong>
                          </p>
                          <ul style="margin: 10px 0 0 0; padding-left: 20px; color: #fca5a5; font-size: 13px; line-height: 1.6;">
                            <li style="margin-bottom: 5px;">Bu e-postayı görmezden gelin</li>
                            <li style="margin-bottom: 5px;">Şifreniz değişmeyecektir</li>
                            <li style="margin-bottom: 0;">Hesap güvenliğiniz için şifrenizi değiştirmeyi düşünün</li>
                          </ul>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Help Section -->
                <tr>
                  <td style="padding: 30px 40px; background: rgba(0, 0, 0, 0.2); border-top: 1px solid rgba(255, 255, 255, 0.1);">
                    <table role="presentation" style="width: 100%; border-collapse: collapse;">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 15px;" width="50">
                          <div style="width: 50px; height: 50px; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                            <span style="font-size: 24px;">❓</span>
                          </div>
                        </td>
                        <td style="vertical-align: middle;">
                          <h4 style="margin: 0 0 5px; color: #ffffff; font-size: 16px; font-weight: 600;">Yardıma mı ihtiyacınız var?</h4>
                          <p style="margin: 0; color: #94a3b8; font-size: 14px;">
                            Destek ekibimize ulaşın: 
                            <a href="mailto:support@chatconnect.com" style="color: #60a5fa; text-decoration: none;">support@chatconnect.com</a>
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Footer -->
                <tr>
                  <td style="padding: 30px 40px; background: rgba(0, 0, 0, 0.3); text-align: center; border-top: 1px solid rgba(255, 255, 255, 0.1);">
                    <p style="margin: 0 0 10px; color: #94a3b8; font-size: 13px;">
                      Bu e-posta ChatConnect tarafından otomatik olarak gönderilmiştir
                    </p>
                    <p style="margin: 0 0 10px; color: #64748b; font-size: 12px;">
                      © 2025 ChatConnect. Tüm hakları saklıdır.
                    </p>
                    <div style="margin-top: 15px;">
                      <a href="#" style="color: #a855f7; text-decoration: none; font-size: 12px; margin: 0 10px;">Güvenlik</a>
                      <span style="color: #475569;">•</span>
                      <a href="#" style="color: #a855f7; text-decoration: none; font-size: 12px; margin: 0 10px;">Destek</a>
                      <span style="color: #475569;">•</span>
                      <a href="#" style="color: #a855f7; text-decoration: none; font-size: 12px; margin: 0 10px;">Gizlilik</a>
                    </div>
                  </td>
                </tr>

              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `
  };

  try {
    await transporter.sendMail(emailOptions);
    console.log('✅ Password reset OTP sent to:', email);
    console.log('🔐 OTP Code:', OTP);
    
    res.json({
      success: true,
      message: 'Verification code sent successfully',
      // Don't send code in production, only for testing
      code: process.env.NODE_ENV === 'development' ? OTP : undefined
    });
  } catch (error) {
    console.error('❌ Email sending error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to send verification code'
    });
  }

})


AuthRouter.post('/verifyResetCode',async (req,res)=>{
  const {OTP,email}=req.body
  if(!OTP || !email){
    res.status(400).json({
      success:'false',
      message:'missing credentials'
    })
  }
  try{
    const hashedOTP=await redisClient.get(`resetPassword:${email}`)

    if(!hashedOTP){
      res.status(400).json({
        success:'false',
        message:'Kodun süresi geçmiş.'
      })
    }
    const isMatch = await bcrypt.compare(String(OTP), String(hashedOTP));
    if (!isMatch) {
      return res.status(401).json({ message: 'invalid password' });
    }

    return res.json({
      success:'true',
      message:'successfully verified'
    })
  }catch(error){
    console.error(error.message)
    res.json({
      success:'false',
      message:error.message
    })
  }
})

AuthRouter.post('/resetPassword',async (req,res)=>{
  const {new_password,email}=req.body
  if(!new_password || !email){
    res.status(400).json({
      success:'false',
      message:'missing credentials'
    })
  }
  try{
    const user=await UserSchema.findOne({email})
    user.password=new_password

    await user.save()

    return res.json({
      success:'true',
      message:'successfully changed password'
    })

  }catch(error){
    console.error(error.message)
    res.status(500).json({
      success:'false',
      message:error.message
    })

  }
})