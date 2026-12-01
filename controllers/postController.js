import fs from "fs";
import imagekit from "../configs/imageKit.js";
import Post from "../models/Post.js";
import { findOrCreateUser } from "./userController.js";
import { createAndEmitNotification } from "./notificationController.js";

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore temp file cleanup errors
  }
};

// Add Post
export const addPost = async (req, res) => {
  const images = req.files || [];

  try {
    const { userId } = await req.auth();
    const { content, post_type } = req.body;

    let image_urls = [];

    if (req.body.image_urls) {
      if (Array.isArray(req.body.image_urls)) {
        image_urls = [...req.body.image_urls];
      } else if (typeof req.body.image_urls === "string") {
        try {
          const parsed = JSON.parse(req.body.image_urls);
          image_urls = Array.isArray(parsed) ? [...parsed] : [parsed];
        } catch {
          if (req.body.image_urls.includes(",")) {
            image_urls = req.body.image_urls
              .split(",")
              .map((url) => url.trim());
          } else {
            image_urls = [req.body.image_urls];
          }
        }
      }
    }

    if (images.length) {
      const uploaded_urls = await Promise.all(
        images.map(async (image) => {
          const fileBuffer = fs.readFileSync(image.path);
          const response = await imagekit.upload({
            file: fileBuffer,
            fileName: image.originalname,
            folder: "posts",
          });

          return imagekit.url({
            path: response.filePath,
            transformation: [
              { quality: "auto" },
              { format: "webp" },
              { width: "1280" },
            ],
          });
        })
      );
      image_urls = [...image_urls, ...uploaded_urls];
    }

    await Post.create({
      user: userId,
      content,
      image_urls,
      post_type,
    });

    res.json({ success: true, message: "Post created successfully" });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  } finally {
    images.forEach((img) => safeUnlink(img?.path));
  }
};

// Get Posts
export const getFeedPosts = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const user = await findOrCreateUser(userId);

    const userIds = [
      userId,
      ...(user?.connections || []),
      ...(user?.following || []),
    ];
    const posts = await Post.find({ user: { $in: userIds } })
      .populate("user")
      .sort({ createdAt: -1 });

    res.json({ success: true, posts: posts.filter((p) => p.user) });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Like Post
export const likePost = async (req, res) => {
  try {
    const { userId } = await req.auth();
    const { postId } = req.body;

    const post = await Post.findById(postId);
    if (!post) {
      return res.json({ success: false, message: "Post not found" });
    }

    if (post.likes_count.includes(userId)) {
      post.likes_count = post.likes_count.filter((id) => id !== userId);
      await post.save();
      return res.json({ success: true, message: "Post unliked" });
    } else {
      post.likes_count.push(userId);
      await post.save();
      res.json({ success: true, message: "Post liked" });
      await createAndEmitNotification({
        recipientId: post.user,
        senderId: userId,
        type: "like",
        text: "liked your post",
        link: `/profile/${userId}`,
        postId: post._id,
      });
      return;
    }
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};
