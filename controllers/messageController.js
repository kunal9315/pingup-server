import fs from "fs";
import imagekit from "../configs/imageKit.js";
import Message from "../models/Message.js";
import {
  addSseClient,
  removeSseClient,
  sendSseEvent,
} from "../configs/sse.js";
import { createAndEmitNotification } from "./notificationController.js";

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore temp file cleanup errors
  }
};

// Controller Function for the SSE endpoint
export const sseController = (req, res) => {
  const { userId } = req.params;
  if (req.userId !== userId) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  console.log("New client connected : ", userId);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", "*");

  addSseClient(userId, res);
  res.write(": connected\n\n");

  req.on("close", () => {
    removeSseClient(userId, res);
    console.log("Client disconnected");
  });
};

// Send Message
export const sendMessage = async (req, res) => {
  const image = req.file;

  try {
    const { userId } = await req.auth();
    const { to_user_id, text } = req.body;

    let media_url = "";
    const message_type = image ? "image" : "text";

    if (message_type === "image") {
      const fileBuffer = fs.readFileSync(image.path);
      const response = await imagekit.upload({
        file: fileBuffer,
        fileName: image.originalname,
      });
      media_url = imagekit.url({
        path: response.filePath,
        transformation: [
          { quality: "auto" },
          { format: "webp" },
          { width: "1280" },
        ],
      });
    }

    const message = await Message.create({
      from_user_id: userId,
      to_user_id,
      text,
      message_type,
      media_url,
    });

    res.json({ success: true, message });

    if (to_user_id !== userId) {
      const messageWithUserData = await Message.findById(message._id).populate(
        "from_user_id"
      );

      sendSseEvent(to_user_id, null, messageWithUserData);

      await createAndEmitNotification({
        recipientId: to_user_id,
        senderId: userId,
        type: "message",
        text: text?.trim() ? text.trim().slice(0, 80) : "Sent you an image",
        link: `/messages/${userId}`,
      });
    }
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  } finally {
    safeUnlink(image?.path);
  }
};

// Get Chat Messages
export const getChatMessages = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { to_user_id } = req.body;

    const messages = await Message.find({
      $or: [
        { from_user_id: userId, to_user_id },
        { from_user_id: to_user_id, to_user_id: userId },
      ],
    }).sort({ createdAt: 1 });

    await Message.updateMany(
      { from_user_id: to_user_id, to_user_id: userId },
      { seen: true }
    );

    res.json({ success: true, messages });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Get User Recent Messages
export const getUserRecentMessages = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const messages = await Message.find({ to_user_id: userId })
      .populate("from_user_id to_user_id")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      messages: messages.filter((m) => m.from_user_id),
    });
  } catch (error) {
    res.json({ success: false, message: error.message });
  }
};
