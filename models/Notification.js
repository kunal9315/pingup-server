import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: String, ref: "User", required: true, index: true },
    sender: { type: String, ref: "User", required: true },
    type: {
      type: String,
      enum: [
        "message",
        "like",
        "follow",
        "connection_request",
        "connection_accepted",
      ],
      required: true,
    },
    text: { type: String, default: "" },
    link: { type: String, default: "/" },
    postId: { type: String, ref: "Post" },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
