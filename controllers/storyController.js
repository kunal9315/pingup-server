import fs from "fs";
import imagekit from "../configs/imageKit.js";
import Story from "../models/Story.js";
import { inngest } from "../inngest/index.js";
import { findOrCreateUser } from "./userController.js";

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore temp file cleanup errors
  }
};

// Add user Story
export const addUserStory = async (req, res) => {
  const media = req.file;

  try {
    const { userId } = await req.auth();
    const { content, media_type, background_color } = req.body;
    let media_url = "";

    if (media_type === "image" || media_type === "video") {
      if (!media) {
        return res.json({
          success: false,
          message: "Media file is required for image/video stories",
        });
      }
      const fileBuffer = fs.readFileSync(media.path);
      const response = await imagekit.upload({
        file: fileBuffer,
        fileName: media.originalname,
      });
      media_url = response.url;
    }

    const story = await Story.create({
      user: userId,
      content,
      media_url,
      media_type,
      background_color,
    });

    try {
      await inngest.send({
        name: "app/story.delete",
        data: { storyId: story._id },
      });
    } catch (err) {
      console.warn("Inngest story-delete scheduling skipped:", err.message);
    }

    res.json({ success: true });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  } finally {
    safeUnlink(media?.path);
  }
};

// Get User Stories
export const getStories = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const user = await findOrCreateUser(userId);

    const userIds = [
      userId,
      ...(user?.connections || []),
      ...(user?.following || []),
    ];

    const stories = await Story.find({ user: { $in: userIds } })
      .populate("user")
      .sort({ createdAt: -1 });

    res.json({ success: true, stories: stories.filter((s) => s.user) });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};
