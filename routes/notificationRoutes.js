import express from "express";
import { protect } from "../middlewares/auth.js";
import {
  clearNotifications,
  getNotifications,
  markNotificationsRead,
} from "../controllers/notificationController.js";

const notificationRouter = express.Router();

notificationRouter.get("/", protect, getNotifications);
notificationRouter.post("/read", protect, markNotificationsRead);
notificationRouter.delete("/clear", protect, clearNotifications);

export default notificationRouter;
