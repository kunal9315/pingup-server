import Notification from "../models/Notification.js";
import { sendSseEvent } from "../configs/sse.js";

/**
 * Persists a notification in MongoDB and pushes it over SSE in real time.
 */
export const createAndEmitNotification = async ({
  recipientId,
  senderId,
  type,
  text = "",
  link = "/",
  postId,
}) => {
  try {
    if (!recipientId || !senderId || recipientId === senderId) return null;

    const created = await Notification.create({
      recipient: recipientId,
      sender: senderId,
      type,
      text,
      link,
      ...(postId ? { postId } : {}),
    });

    const populated = await Notification.findById(created._id).populate(
      "sender",
      "full_name username profile_picture"
    );

    if (populated) {
      sendSseEvent(recipientId, "notification", populated);
    }

    return populated;
  } catch (error) {
    console.warn("Notification emit skipped:", error.message);
    return null;
  }
};

// Get notifications for the signed-in user
export const getNotifications = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const notifications = await Notification.find({ recipient: userId })
      .populate("sender", "full_name username profile_picture")
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      notifications: notifications.filter((n) => n.sender),
    });
  } catch (error) {
    res.json({ success: false, message: error.message });
  }
};

// Mark single or all notifications as read
export const markNotificationsRead = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { notificationId, all } = req.body;

    if (all) {
      await Notification.updateMany(
        { recipient: userId, read: false },
        { read: true }
      );
    } else if (notificationId) {
      await Notification.findOneAndUpdate(
        { _id: notificationId, recipient: userId },
        { read: true }
      );
    }

    res.json({ success: true });
  } catch (error) {
    res.json({ success: false, message: error.message });
  }
};

// Clear all notifications for the signed-in user
export const clearNotifications = async (req, res) => {
  try {
    const { userId } = await req.auth();
    await Notification.deleteMany({ recipient: userId });
    res.json({ success: true });
  } catch (error) {
    res.json({ success: false, message: error.message });
  }
};
