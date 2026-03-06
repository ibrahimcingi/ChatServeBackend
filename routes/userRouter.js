import express from 'express'
import dotenv from 'dotenv'
import bcrypt from 'bcrypt'
import redisClient from '../redis/redisClient.js'
import UserSchema from '../models/UserSchema.js'
import transporter from '../config/nodeMailer.js'


dotenv.config()

export const UserRouter=express.Router()

UserRouter.post('/sendVerificationEmail',async  (req, res) => {
  const { name, email } = req.body;

  if (!name || !email) {
    return res.json({
      success: 'false',
      message: 'missing credentials'
    });
  }

  await redisClient.del(`otp:${email}`);
  
  // Generate 6-digit verification code
  const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();

  const code=await bcrypt.hash(String(verificationCode), 10);

  await redisClient.setEx(`otp:${email}`,300,code);
  

  const emailOptions = {
    from: process.env.SENDER_EMAIL,
    to: email,
    subject: "ChatConnect - E-posta Doğrulama Kodu",
    text: `Merhaba ${name}! ChatConnect hesabınızı doğrulamak için kullanacağınız kod: ${verificationCode}. Bu kod 5 dakika geçerlidir.`,
    html: `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>E-posta Doğrulama</title>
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
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                      </svg>
                    </div>
                    <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 700; text-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);">
                      ChatConnect
                    </h1>
                  </td>
                </tr>

                <!-- Content -->
                <tr>
                  <td style="padding: 40px 40px 20px;">
                    <h2 style="margin: 0 0 20px; color: #ffffff; font-size: 24px; font-weight: 700;">
                      Hoş Geldiniz, ${name}! 👋
                    </h2>
                    <p style="margin: 0 0 20px; color: #e2e8f0; font-size: 16px; line-height: 1.6;">
                      ChatConnect'e kayıt olduğunuz için teşekkür ederiz. E-posta adresinizi doğrulamak için aşağıdaki kodu kullanın:
                    </p>

                    <!-- Verification Code Box -->
                    <table role="presentation" style="width: 100%; border-collapse: collapse; margin: 30px 0;">
                      <tr>
                        <td align="center">
                          <div style="background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); border-radius: 12px; padding: 30px; display: inline-block;">
                            <p style="margin: 0 0 10px; color: rgba(255, 255, 255, 0.8); font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">
                              Doğrulama Kodu
                            </p>
                            <p style="margin: 0; color: #ffffff; font-size: 42px; font-weight: 700; letter-spacing: 8px; font-family: 'Courier New', monospace;">
                              ${verificationCode}
                            </p>
                          </div>
                        </td>
                      </tr>
                    </table>

                    <p style="margin: 0 0 10px; color: #cbd5e1; font-size: 15px; line-height: 1.6;">
                      Bu kod <strong style="color: #ffffff;">5 dakika</strong> süreyle geçerlidir.
                    </p>

                    <!-- Warning Box -->
                    <table role="presentation" style="width: 100%; border-collapse: collapse; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 12px; margin: 20px 0;">
                      <tr>
                        <td style="padding: 15px;">
                          <p style="margin: 0; color: #fca5a5; font-size: 13px; line-height: 1.6;">
                            ⚠️ <strong>Güvenlik Uyarısı:</strong> Bu kodu kimseyle paylaşmayın. ChatConnect ekibi asla bu kodu sizden istemez.
                          </p>
                        </td>
                      </tr>
                    </table>

                    <p style="margin: 20px 0 0; color: #94a3b8; font-size: 14px; line-height: 1.6;">
                      Eğer bu kaydı siz yapmadıysanız, lütfen bu e-postayı görmezden gelin.
                    </p>
                  </td>
                </tr>

                <!-- Features Section -->
                <tr>
                  <td style="padding: 30px 40px; background: rgba(0, 0, 0, 0.2);">
                    <p style="margin: 0 0 15px; color: #ffffff; font-size: 16px; font-weight: 600;">
                      ChatConnect ile neler yapabilirsiniz?
                    </p>
                    <table role="presentation" style="width: 100%; border-collapse: collapse;">
                      <tr>
                        <td style="padding: 8px 0;">
                          <span style="color: #22c55e; font-size: 18px; margin-right: 10px;">✓</span>
                          <span style="color: #cbd5e1; font-size: 14px;">WhatsApp & Instagram otomasyonu</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0;">
                          <span style="color: #22c55e; font-size: 18px; margin-right: 10px;">✓</span>
                          <span style="color: #cbd5e1; font-size: 14px;">AI destekli müşteri yanıtları</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0;">
                          <span style="color: #22c55e; font-size: 18px; margin-right: 10px;">✓</span>
                          <span style="color: #cbd5e1; font-size: 14px;">7/24 otomatik destek</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 8px 0;">
                          <span style="color: #22c55e; font-size: 18px; margin-right: 10px;">✓</span>
                          <span style="color: #cbd5e1; font-size: 14px;">Detaylı analitik ve raporlama</span>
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
                    <p style="margin: 0 0 15px; color: #64748b; font-size: 12px;">
                      © 2025 ChatConnect. Tüm hakları saklıdır.
                    </p>
                    <div style="margin-top: 15px;">
                      <a href="#" style="color: #a855f7; text-decoration: none; font-size: 12px; margin: 0 10px;">Yardım</a>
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
    console.log('✅ Verification email sent to:', email);
    console.log('📧 Verification code:', verificationCode);
    
    res.json({
      success: true,
      message: 'Verification email sent successfully',
      // Don't send code in production, only for testing
      code: process.env.NODE_ENV === 'development' ? verificationCode : undefined
    });
  } catch (error) {
    console.error('❌ Email sending error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to send verification email'
    });
  }
});


UserRouter.post('/verifyRegisterCode',async (req,res)=>{
  const {givenCode,email}=req.body
  console.log(givenCode)
  try{
    if(!givenCode || !email){
      return res.json({
        success: 'false',
        message: 'missing credentials'
      });
  
    }
    const savedCode = await redisClient.get(`otp:${email}`);

    console.log(savedCode)
    
  
    if(!savedCode){
      return res.json({
        success: 'false',
        message: 'code is expired'
      });
    }
  
    const isMatch = await bcrypt.compare(String(givenCode), String(savedCode));
    if(!isMatch){
      return res.json({
        success: 'false',
        message: 'incorrect code'
      });
    }
  
    return res.json({
      success:'true',
      message:'code verified'
    })

  }catch(error){
    return res.json({
      success: 'false',
      message: error.message
    });

  }
  
})

UserRouter.post('/register',async (req,res)=>{
  const {phone_number,password,name,email}=req.body

  if(!phone_number || !password || !name || !email){
    return res.status(400).json({
      success:'false',
      message:'missing credentials'
    })
  }

  const existingUser=await UserSchema.findOne({email})
  if(existingUser){
    return res.status(400).json({
      success:'false',
      message:'this email has already signed up'
    })
  }

  const emailOptions = {
    from: process.env.SENDER_EMAIL,
    to: email,
    subject: "🎉 ChatConnect'e Hoş Geldiniz!",
    text: `Merhaba ${name}! ChatConnect ailesine hoş geldiniz. Hesabınız başarıyla oluşturuldu ve hemen kullanmaya başlayabilirsiniz.`,
    html: `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Hoş Geldiniz</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a;">
        <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #0f172a;">
          <tr>
            <td align="center" style="padding: 40px 20px;">
              <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse; background: linear-gradient(135deg, #1e293b 0%, #312e81 100%); border-radius: 16px; overflow: hidden; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);">
                
                <!-- Header with Confetti Effect -->
                <tr>
                  <td style="padding: 50px 40px 40px; text-align: center; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); position: relative;">
                    <!-- Confetti decorations -->
                    <div style="position: absolute; top: 20px; left: 20px; font-size: 24px;">🎊</div>
                    <div style="position: absolute; top: 30px; right: 30px; font-size: 24px;">🎉</div>
                    <div style="position: absolute; bottom: 20px; left: 40px; font-size: 20px;">✨</div>
                    <div style="position: absolute; bottom: 30px; right: 20px; font-size: 20px;">🎈</div>
                    
                    <div style="display: inline-block; background: rgba(255, 255, 255, 0.2); padding: 20px; border-radius: 50%; margin-bottom: 20px;">
                      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                      </svg>
                    </div>
                    <h1 style="margin: 0 0 10px; color: #ffffff; font-size: 32px; font-weight: 700; text-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);">
                      Hoş Geldiniz!
                    </h1>
                    <p style="margin: 0; color: rgba(255, 255, 255, 0.9); font-size: 16px;">
                      ChatConnect ailesine katıldığınız için mutluyuz
                    </p>
                  </td>
                </tr>

                <!-- Welcome Message -->
                <tr>
                  <td style="padding: 40px 40px 30px;">
                    <h2 style="margin: 0 0 20px; color: #ffffff; font-size: 26px; font-weight: 700;">
                      Merhaba ${name}! 👋
                    </h2>
                    <p style="margin: 0 0 20px; color: #e2e8f0; font-size: 16px; line-height: 1.7;">
                      ChatConnect'e katıldığınız için teşekkür ederiz! Hesabınız başarıyla oluşturuldu ve şimdi WhatsApp & Instagram otomasyonunun gücünü keşfetmeye hazırsınız.
                    </p>
                    <p style="margin: 0; color: #cbd5e1; font-size: 15px; line-height: 1.7;">
                      AI destekli botunuz sayesinde müşterilerinize 7/24 anında yanıt verebilir, işletmenizi bir üst seviyeye taşıyabilirsiniz.
                    </p>
                  </td>
                </tr>

                <!-- Quick Start Guide -->
                <tr>
                  <td style="padding: 0 40px 30px;">
                    <table role="presentation" style="width: 100%; border-collapse: collapse; background: rgba(168, 85, 247, 0.1); border: 1px solid rgba(168, 85, 247, 0.3); border-radius: 12px;">
                      <tr>
                        <td style="padding: 25px;">
                          <h3 style="margin: 0 0 20px; color: #ffffff; font-size: 18px; font-weight: 600;">
                            🚀 Hızlı Başlangıç
                          </h3>
                          
                          <!-- Step 1 -->
                          <div style="margin-bottom: 15px; padding-left: 25px; position: relative;">
                            <div style="position: absolute; left: 0; top: 2px; width: 24px; height: 24px; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); border-radius: 50%; color: white; font-size: 12px; font-weight: bold; display: flex; align-items: center; justify-content: center;">1</div>
                            <p style="margin: 0; color: #e2e8f0; font-size: 14px; line-height: 1.6;">
                              <strong style="color: #ffffff;">Dashboard'a giriş yapın</strong><br/>
                              <span style="color: #94a3b8; font-size: 13px;">Hesabınızla giriş yaparak kontrol panelinize erişin</span>
                            </p>
                          </div>

                          <!-- Step 2 -->
                          <div style="margin-bottom: 15px; padding-left: 25px; position: relative;">
                            <div style="position: absolute; left: 0; top: 2px; width: 24px; height: 24px; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); border-radius: 50%; color: white; font-size: 12px; font-weight: bold; display: flex; align-items: center; justify-content: center;">2</div>
                            <p style="margin: 0; color: #e2e8f0; font-size: 14px; line-height: 1.6;">
                              <strong style="color: #ffffff;">WhatsApp & Instagram bağlayın</strong><br/>
                              <span style="color: #94a3b8; font-size: 13px;">İşletme hesaplarınızı platformumuza bağlayın</span>
                            </p>
                          </div>

                          <!-- Step 3 -->
                          <div style="margin-bottom: 0; padding-left: 25px; position: relative;">
                            <div style="position: absolute; left: 0; top: 2px; width: 24px; height: 24px; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); border-radius: 50%; color: white; font-size: 12px; font-weight: bold; display: flex; align-items: center; justify-content: center;">3</div>
                            <p style="margin: 0; color: #e2e8f0; font-size: 14px; line-height: 1.6;">
                              <strong style="color: #ffffff;">Botunuzu eğitin</strong><br/>
                              <span style="color: #94a3b8; font-size: 13px;">İşletmenizin bilgileriyle AI'ı eğitin ve başlayın</span>
                            </p>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- CTA Button -->
                <tr>
                  <td style="padding: 0 40px 30px;" align="center">
                    <a href="${process.env.DASHBOARD_URL || 'http://localhost:8000/Dashboard'}" style="display: inline-block; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); color: #ffffff; text-decoration: none; padding: 16px 40px; border-radius: 12px; font-weight: 600; font-size: 16px; box-shadow: 0 10px 25px rgba(168, 85, 247, 0.3);">
                      Dashboard'a Git →
                    </a>
                  </td>
                </tr>

                <!-- Features Grid -->
                <tr>
                  <td style="padding: 30px 40px; background: rgba(0, 0, 0, 0.2); border-top: 1px solid rgba(255, 255, 255, 0.1);">
                    <h3 style="margin: 0 0 20px; color: #ffffff; font-size: 18px; font-weight: 600; text-align: center;">
                      Neler Yapabilirsiniz?
                    </h3>
                    
                    <table role="presentation" style="width: 100%; border-collapse: collapse;">
                      <tr>
                        <td style="width: 50%; padding: 10px 10px 10px 0; vertical-align: top;">
                          <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 15px;">
                            <div style="font-size: 24px; margin-bottom: 8px;">🤖</div>
                            <p style="margin: 0; color: #ffffff; font-size: 14px; font-weight: 600; margin-bottom: 5px;">AI Otomasyon</p>
                            <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.5;">Otomatik müşteri yanıtları</p>
                          </div>
                        </td>
                        <td style="width: 50%; padding: 10px 0 10px 10px; vertical-align: top;">
                          <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 15px;">
                            <div style="font-size: 24px; margin-bottom: 8px;">📊</div>
                            <p style="margin: 0; color: #ffffff; font-size: 14px; font-weight: 600; margin-bottom: 5px;">Analitik</p>
                            <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.5;">Detaylı performans takibi</p>
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td style="width: 50%; padding: 10px 10px 10px 0; vertical-align: top;">
                          <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 15px;">
                            <div style="font-size: 24px; margin-bottom: 8px;">👥</div>
                            <p style="margin: 0; color: #ffffff; font-size: 14px; font-weight: 600; margin-bottom: 5px;">İnsan Devralma</p>
                            <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.5;">Gerektiğinde kontrol sizde</p>
                          </div>
                        </td>
                        <td style="width: 50%; padding: 10px 0 10px 10px; vertical-align: top;">
                          <div style="background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 15px;">
                            <div style="font-size: 24px; margin-bottom: 8px;">🔔</div>
                            <p style="margin: 0; color: #ffffff; font-size: 14px; font-weight: 600; margin-bottom: 5px;">Bildirimler</p>
                            <p style="margin: 0; color: #94a3b8; font-size: 12px; line-height: 1.5;">Anlık uyarılar</p>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Support Section -->
                <tr>
                  <td style="padding: 30px 40px; background: rgba(59, 130, 246, 0.1); border-top: 1px solid rgba(59, 130, 246, 0.3);">
                    <table role="presentation" style="width: 100%; border-collapse: collapse;">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 15px;" width="50">
                          <div style="width: 50px; height: 50px; background: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%); border-radius: 50%; display: flex; align-items: center; justify-content: center;">
                            <span style="font-size: 24px;">💬</span>
                          </div>
                        </td>
                        <td style="vertical-align: middle;">
                          <h4 style="margin: 0 0 5px; color: #ffffff; font-size: 16px; font-weight: 600;">Yardıma mı ihtiyacınız var?</h4>
                          <p style="margin: 0; color: #94a3b8; font-size: 14px;">
                            Destek ekibimiz size yardımcı olmak için burada. 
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
                    <p style="margin: 0 0 15px; color: #94a3b8; font-size: 13px;">
                      ChatConnect ile müşteri deneyiminizi dönüştürün 🚀
                    </p>
                    <p style="margin: 0 0 10px; color: #64748b; font-size: 12px;">
                      © 2025 ChatConnect. Tüm hakları saklıdır.
                    </p>
                    <div style="margin-top: 15px;">
                      <a href="#" style="color: #a855f7; text-decoration: none; font-size: 12px; margin: 0 10px;">Yardım Merkezi</a>
                      <span style="color: #475569;">•</span>
                      <a href="#" style="color: #a855f7; text-decoration: none; font-size: 12px; margin: 0 10px;">Dokümantasyon</a>
                      <span style="color: #475569;">•</span>
                      <a href="#" style="color: #a855f7; text-decoration: none; font-size: 12px; margin: 0 10px;">İletişim</a>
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

  UserSchema.create(req.body)
  .then(user => {
    res.status(200).json(user); 
    transporter.sendMail(emailOptions)
      .then(() => console.log('Welcome mail sent'))
      .catch(err => console.log('Mail error:', err.message));
  })
  .catch(err => res.status(500).json({ message: err.message }));
  
})


UserRouter.get('/getAll',async(req,res)=>{
  const users=await UserSchema.find({})
  res.json({
    users
  })
})

UserRouter.delete('/deleteLoginHistory',async (req,res)=>{
  const {email} = req.body
  try{
    const user=await UserSchema.findOne({email})
    user.loginHistory=[]
    await user.save()

    res.status(200).json({
      success:true,
      message:'successfully deleted login history'
    })

  }catch(error){
    res.status(error.status).json({
      success:false,
      message:error.message

    })
  }
 
})