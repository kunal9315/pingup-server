import ImageKit from "imagekit";

const publicKey = process.env.IMAGEKIT_PUBLIC_KEY;
const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT;

const hasValidImageKitConfig =
  publicKey &&
  privateKey &&
  urlEndpoint &&
  !publicKey.startsWith("your_") &&
  !privateKey.startsWith("your_");

let imagekit;

if (publicKey && privateKey && urlEndpoint) {
  imagekit = new ImageKit({
    publicKey,
    privateKey,
    urlEndpoint,
  });
} else {
  console.warn(
    "ImageKit credentials are missing in server/.env. Media uploads will fail until configured."
  );
  imagekit = {
    upload: async () => {
      throw new Error("ImageKit is not configured in server/.env");
    },
    url: () => "",
  };
}

if (!hasValidImageKitConfig) {
  console.warn(
    "ImageKit is using placeholder values in server/.env. Update IMAGEKIT_* keys for uploads."
  );
}

export default imagekit;
