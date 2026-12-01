import imagekit from "../configs/imageKit.js";
import { inngest } from "../inngest/index.js";
import Connection from "../models/Connection.js";
import Post from "../models/Post.js";
import User from "../models/User.js";
import fs from "fs";
import { createAndEmitNotification } from "./notificationController.js";

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore temp file cleanup errors
  }
};

const escapeRegex = (str = "") => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Helper to look up a user document by ID.
 */
export const findOrCreateUser = async (userId) => {
  return User.findById(userId);
};

// Get User Data using userId
export const getUserData = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const user = await User.findById(userId);

    if (!user) {
      return res.json({ success: false, message: "User not found" });
    }

    res.json({ success: true, user });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Update User Data
export const updateUserData = async (req, res) => {
  const profile = req.files?.profile?.[0];
  const cover = req.files?.cover?.[0];

  try {
    const { userId } = await req.auth();
    let { username, bio, location, full_name } = req.body;

    const tempUser = await User.findById(userId);
    if (!tempUser) {
      return res.json({ success: false, message: "User not found" });
    }

    if (!username) username = tempUser.username;

    if (tempUser.username !== username) {
      const normalized = username.trim().toLowerCase();
      const existing = await User.findOne({ username: normalized });
      if (existing) {
        username = tempUser.username;
      } else {
        username = normalized;
      }
    }

    const updatedData = {
      username,
      bio,
      location,
      full_name: full_name || tempUser.full_name,
    };

    if (profile) {
      const buffer = fs.readFileSync(profile.path);
      const response = await imagekit.upload({
        file: buffer,
        fileName: profile.originalname,
      });

      updatedData.profile_picture = imagekit.url({
        path: response.filePath,
        transformation: [
          { quality: "auto" },
          { format: "webp" },
          { width: "512" },
        ],
      });
    }

    if (cover) {
      const buffer = fs.readFileSync(cover.path);
      const response = await imagekit.upload({
        file: buffer,
        fileName: cover.originalname,
      });

      updatedData.cover_photo = imagekit.url({
        path: response.filePath,
        transformation: [
          { quality: "auto" },
          { format: "webp" },
          { width: "1280" },
        ],
      });
    }

    const user = await User.findByIdAndUpdate(userId, updatedData, {
      new: true,
    });

    res.json({ success: true, user, message: "Profile updated successfully" });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  } finally {
    safeUnlink(profile?.path);
    safeUnlink(cover?.path);
  }
};

// Find Users using username, email, location, name
export const discoverUsers = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { input = "" } = req.body;
    const regex = new RegExp(escapeRegex(input.trim()), "i");

    const allUsers = await User.find({
      $or: [
        { username: regex },
        { email: regex },
        { full_name: regex },
        { location: regex },
      ],
    });

    const filteredUsers = allUsers.filter((user) => user._id !== userId);

    res.json({ success: true, users: filteredUsers });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Follow User
export const followUser = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { id } = req.body;

    if (id === userId) {
      return res.json({ success: false, message: "Cannot follow yourself" });
    }

    const [user, toUser] = await Promise.all([
      User.findById(userId),
      User.findById(id),
    ]);

    if (!user || !toUser) {
      return res.json({ success: false, message: "User not found" });
    }

    if (user.following.includes(id)) {
      return res.json({
        success: false,
        message: "You are already following this user",
      });
    }

    user.following.push(id);
    await user.save();

    if (!toUser.followers.includes(userId)) {
      toUser.followers.push(userId);
      await toUser.save();
    }

    res.json({ success: true, message: "Now you are following this user" });
    await createAndEmitNotification({
      recipientId: id,
      senderId: userId,
      type: "follow",
      text: "started following you",
      link: `/profile/${userId}`,
    });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Unfollow User
export const unfollowUser = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { id } = req.body;

    const [user, toUser] = await Promise.all([
      User.findById(userId),
      User.findById(id),
    ]);

    if (!user || !toUser) {
      return res.json({ success: false, message: "User not found" });
    }

    user.following = user.following.filter((followedId) => followedId !== id);
    await user.save();

    toUser.followers = toUser.followers.filter(
      (followerId) => followerId !== userId
    );
    await toUser.save();

    res.json({
      success: true,
      message: "You are no longer following this user",
    });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Send Connection Request
export const sendConnectionRequest = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { id } = req.body;

    if (id === userId) {
      return res.json({
        success: false,
        message: "Cannot connect with yourself",
      });
    }

    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const connectionRequests = await Connection.find({
      from_user_id: userId,
      createdAt: { $gt: last24Hours },
    });

    if (connectionRequests.length >= 20) {
      return res.json({
        success: false,
        message:
          "You have sent more than 20 connection requests in the last 24 hours",
      });
    }

    const connection = await Connection.findOne({
      $or: [
        { from_user_id: userId, to_user_id: id },
        { from_user_id: id, to_user_id: userId },
      ],
    });

    if (!connection) {
      const newConnection = await Connection.create({
        from_user_id: userId,
        to_user_id: id,
      });

      try {
        await inngest.send({
          name: "app/connection-request",
          data: { connectionId: newConnection._id },
        });
      } catch (err) {
        console.warn("Inngest event skipped:", err.message);
      }

      res.json({
        success: true,
        message: "Connection request sent successfully",
      });
      await createAndEmitNotification({
        recipientId: id,
        senderId: userId,
        type: "connection_request",
        text: "sent you a connection request",
        link: "/connections",
      });
      return;
    } else if (connection.status === "accepted") {
      return res.json({
        success: false,
        message: "You are already connected with this user",
      });
    }

    return res.json({ success: false, message: "Connection request pending" });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Get User Connections
export const getUserConnections = async (req, res) => {
  try {
    const { userId } = await req.auth();

    const user = await User.findById(userId).populate(
      "connections followers following"
    );

    const connections = (user?.connections || []).filter(Boolean);
    const followers = (user?.followers || []).filter(Boolean);
    const following = (user?.following || []).filter(Boolean);

    const pendingConnections = (
      await Connection.find({ to_user_id: userId, status: "pending" }).populate(
        "from_user_id"
      )
    )
      .map((connection) => connection.from_user_id)
      .filter(Boolean);

    res.json({
      success: true,
      connections,
      followers,
      following,
      pendingConnections,
    });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Accept Connection Request
export const acceptConnectionRequest = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { id } = req.body;

    const connection = await Connection.findOne({
      from_user_id: id,
      to_user_id: userId,
    });

    if (!connection) {
      return res.json({ success: false, message: "Connection not found" });
    }

    const [user, toUser] = await Promise.all([
      User.findById(userId),
      User.findById(id),
    ]);

    if (!user || !toUser) {
      return res.json({ success: false, message: "User not found" });
    }

    if (!user.connections.includes(id)) {
      user.connections.push(id);
      await user.save();
    }

    if (!toUser.connections.includes(userId)) {
      toUser.connections.push(userId);
      await toUser.save();
    }

    connection.status = "accepted";
    await connection.save();

    res.json({ success: true, message: "Connection accepted successfully" });
    await createAndEmitNotification({
      recipientId: id,
      senderId: userId,
      type: "connection_accepted",
      text: "accepted your connection request",
      link: `/messages/${userId}`,
    });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Get User Profiles
export const getUserProfiles = async (req, res) => {
  try {
    const { profileId } = req.body;
    const profile = await User.findById(profileId);

    if (!profile) {
      return res.json({ success: false, message: "Profile not found" });
    }

    const posts = await Post.find({ user: profileId })
      .populate("user")
      .sort({ createdAt: -1 });

    res.json({ success: true, profile, posts });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};
