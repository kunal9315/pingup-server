import express from "express";
import {
  changePassword,
  getMe,
  login,
  logout,
  register,
} from "../controllers/authController.js";
import { protect } from "../middlewares/auth.js";

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.post("/logout", logout);
authRouter.get("/me", protect, getMe);
authRouter.post("/change-password", protect, changePassword);

export default authRouter;
