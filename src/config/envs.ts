import 'dotenv/config';
import { get } from 'env-var';

export const envs = {
  PORT: get('PORT').required().asPortNumber(),
  POSTGRES_USER: get('POSTGRES_USER').required().asString(),
  POSTGRES_PASSWORD: get('POSTGRES_PASSWORD').required().asString(),
  POSTGRES_DB: get('POSTGRES_DB').required().asString(),
  JWT_SEED: get('JWT_SEED').required().asString(),
  EMAIL_KEY: get('EMAIL_KEY').required().asString(),
  CLOUDINARY_CLOUD_NAME: get('CLOUDINARY_CLOUD_NAME').default('').asString(),
  CLOUDINARY_API_KEY: get('CLOUDINARY_API_KEY').default('').asString(),
  CLOUDINARY_API_SECRET: get('CLOUDINARY_API_SECRET').default('').asString(),
  IMAGE_STORAGE_PROVIDER: get('IMAGE_STORAGE_PROVIDER').default('cloudinary').asString(),
}