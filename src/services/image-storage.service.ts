import { v2 as cloudinary } from "cloudinary";

export interface ImageStorage {
  upload(key: string, buffer: Buffer, contentType: "image/webp"): Promise<string>;
  delete(key: string): Promise<void>;
}

class CloudinaryImageStorage implements ImageStorage {
  constructor() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      throw new Error("Cloudinary no esta configurado.");
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }

  async upload(key: string, buffer: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          public_id: key,
          folder: "fastteat",
          resource_type: "image",
          overwrite: true,
          invalidate: true,
          format: "webp",
        },
        (error, result) => {
          if (error || !result?.secure_url) {
            reject(error ?? new Error("No se pudo subir la imagen."));
            return;
          }
          resolve(result.secure_url);
        },
      );

      stream.end(buffer);
    });
  }

  async delete(key: string): Promise<void> {
    await cloudinary.uploader.destroy(`fastteat/${key}`, {
      resource_type: "image",
      invalidate: true,
    });
  }
}

export class ImageStorageFactory {
  static create(): ImageStorage {
    const provider = (process.env.IMAGE_STORAGE_PROVIDER ?? "cloudinary").toLowerCase();

    if (provider === "cloudinary") {
      return new CloudinaryImageStorage();
    }

    throw new Error(`Proveedor de almacenamiento no soportado: ${provider}`);
  }
}
