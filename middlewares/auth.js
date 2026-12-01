import jwt from "jsonwebtoken";

export const getJwtSecret = () =>
  process.env.JWT_SECRET || "pingup_dev_secret_change_in_production";

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.split(" ")[1]
        : req.query?.token;

    if (!token || token === "null" || token === "undefined") {
      return res
        .status(401)
        .json({ success: false, message: "Not authenticated" });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    if (!decoded?.userId) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid authentication token" });
    }

    req.userId = decoded.userId;
    req.auth = () => ({ userId: decoded.userId });

    next();
  } catch (error) {
    const message =
      error.name === "TokenExpiredError"
        ? "Session expired. Please sign in again."
        : "Not authenticated";
    return res.status(401).json({ success: false, message });
  }
};
