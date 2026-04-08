const express = require("express");
const jwt = require("jsonwebtoken");
const axios = require("axios");
const User = require("../models/User");

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || "devflow-secret-key-2024";

const GITHUB_CLIENT_ID = "Ov23li8YWwY49OA2iDpg";
const GITHUB_CLIENT_SECRET = "c2239117bdee1f943ee08ee2395d912d4fdcb168";

const GOOGLE_CLIENT_ID = "113695154998-0v28ad6ku3svcbndg80t1ffhpv0ptf0u.apps.googleusercontent.com";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
const GOOGLE_REDIRECT_URI = "http://localhost:3000/auth/google/callback";

const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const sendOTPEmail = async (email, otp) => {
  const nodemailer = require("nodemailer");
  
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER || "devflowOTP@gmail.com",
      pass: process.env.EMAIL_PASS || "your-app-password"
    }
  });

  const mailOptions = {
    from: "devflowOTP@gmail.com",
    to: email,
    subject: "DevFlow - Email Verification OTP",
    html: `
      <div style="font-family: 'Segoe UI', sans-serif; max-width: 500px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #22d3ee, #a855f7); padding: 30px; border-radius: 12px;">
          <h2 style="color: #0a0e17; margin: 0;">DevFlow Verification</h2>
        </div>
        <div style="background: #111827; padding: 30px; border-radius: 12px; margin-top: -10px;">
          <p style="color: #f8fafc; font-size: 16px;">Your verification code is:</p>
          <div style="background: #1e293b; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0;">
            <span style="font-size: 36px; font-weight: bold; color: #22d3ee; letter-spacing: 8px;">${otp}</span>
          </div>
          <p style="color: #94a3b8; font-size: 14px;">This code expires in 10 minutes.</p>
        </div>
      </div>
    `
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (err) {
    console.log("Email send error:", err.message);
    return false;
  }
};

router.post("/register", async (req, res) => {
  try {
    console.log("Register request:", req.body);
    const { username, email, password, confirmPassword } = req.body;
    
    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }
    
    const existingUser = await User.findOne({ $or: [{ username }, { email }] });
    if (existingUser) {
      return res.status(400).json({ message: "Username or email already exists" });
    }

    const bcrypt = require("bcryptjs");
    const hashedPassword = await bcrypt.hash(password, 10);
    const otp = generateOTP();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

    const user = new User({ 
      username, 
      email, 
      password: hashedPassword,
      otp,
      otpExpires,
      authProvider: "local"
    });

    await user.save();
    console.log("User created:", user._id);

    await sendOTPEmail(email, otp);

    res.status(201).json({ 
      message: "OTP sent to your email. Please verify.",
      email: email.replace(/(.{2})(.*)(@.*)/, "$1***$3")
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ message: err.message });
  }
});

router.post("/verify-otp", async (req, res) => {
  try {
    const { email, otp } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    if (user.otp !== otp || user.otpExpires < new Date()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    user.isVerified = true;
    user.otp = undefined;
    user.otpExpires = undefined;
    await user.save();

    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "7d" });
    
    res.json({
      token,
      user: { _id: user._id, username: user.username, email: user.email },
      message: "Email verified successfully"
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/resend-otp", async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: "Email already verified" });
    }

    const otp = generateOTP();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

    user.otp = otp;
    user.otpExpires = otpExpires;
    await user.save();

    await sendOTPEmail(email, otp);

    res.json({ message: "OTP resent successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    
    let user = await User.findOne({ 
      $or: [{ username }, { email: username }], 
      authProvider: "local" 
    });
    
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    if (!user.isVerified) {
      return res.status(400).json({ 
        message: "Email not verified",
        needsVerification: true,
        email: user.email
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "7d" });
    
    res.json({
      token,
      user: { _id: user._id, username: user.username, email: user.email }
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/github", (req, res) => {
  console.log("GitHub auth requested");
  const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&redirect_uri=http://localhost:3000/auth/github/callback&scope=read:user`;
  res.json({ url: githubAuthUrl });
});

router.post("/github/callback", async (req, res) => {
  try {
    console.log("GitHub callback received:", req.body);
    const { code } = req.body;

    const tokenResponse = await axios.post(
      "https://github.com/login/oauth/access_token",
      {
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code
      },
      { headers: { Accept: "application/json" } }
    );

    console.log("GitHub token response:", tokenResponse.data);
    const accessToken = tokenResponse.data.access_token;

    const userResponse = await axios.get("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    console.log("GitHub user:", userResponse.data);

    let user = await User.findOne({ githubId: userResponse.data.id.toString() });

    if (!user) {
      user = new User({
        username: userResponse.data.login,
        email: userResponse.data.email || `${userResponse.data.login}@github.com`,
        password: `github_${Math.random().toString(36)}`,
        githubId: userResponse.data.id.toString(),
        githubAccessToken: accessToken,
        isVerified: true,
        authProvider: "github"
      });
      await user.save();
    } else {
      user.githubAccessToken = accessToken;
      await user.save();
    }

    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "7d" });

    res.json({
      token,
      user: { _id: user._id, username: user.username, email: user.email }
    });
  } catch (err) {
    console.error("GitHub callback error:", err.response?.data || err.message);
    res.status(500).json({ message: err.message });
  }
});

router.get("/google", (req, res) => {
  console.log("Google auth requested");
  const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${GOOGLE_CLIENT_ID}&redirect_uri=${encodeURIComponent(GOOGLE_REDIRECT_URI)}&response_type=code&scope=openid email profile&access_type=offline`;
  res.json({ url: googleAuthUrl });
});

router.post("/google/callback", async (req, res) => {
  try {
    console.log("Google callback received:", req.body);
    const { code } = req.body;

    const tokenResponse = await axios.post("https://oauth2.googleapis.com/token", {
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      code,
      redirect_uri: GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code"
    });

    console.log("Google token response:", tokenResponse.data);
    const { access_token } = tokenResponse.data;

    const userResponse = await axios.get("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${access_token}` }
    });

    console.log("Google user:", userResponse.data);

    let user = await User.findOne({ email: userResponse.data.email });

    if (!user) {
      user = new User({
        username: userResponse.data.name || userResponse.data.email.split("@")[0],
        email: userResponse.data.email,
        password: `google_${Math.random().toString(36)}`,
        googleId: userResponse.data.id,
        isVerified: true,
        authProvider: "google"
      });
      await user.save();
    }

    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "7d" });

    res.json({
      token,
      user: { _id: user._id, username: user.username, email: user.email }
    });
  } catch (err) {
    console.error("Google callback error:", err.response?.data || err.message);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;