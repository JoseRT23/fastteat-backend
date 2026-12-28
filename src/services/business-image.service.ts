import sharp from "sharp";
import { CustomError } from "../utils/errors/custom.errors";
import { prisma } from "../config/prisma";
import { ImageStorageFactory } from "./image-storage.service";

type ImageKind = "logo" | "banner" | "menu";

const MAX_BYTES: Record<ImageKind, number> = {
  logo: 2 * 1024 * 1024,
  banner: 5 * 1024 * 1024,
  menu: 5 * 1024 * 1024,
};

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const parseMenuUrls = (value?: string | null): string[] => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return value ? [value] : [];
  }
};

const ensureOwnerBusiness = async (businessId: string, userBusinessId?: string) => {
  if (!businessId || !userBusinessId || businessId !== userBusinessId) {
    throw CustomError.forbidden("No tienes permisos para modificar este negocio.");
  }

  const business = await prisma.business.findUnique({
    where: { business_id: businessId },
  });

  if (!business) {
    throw CustomError.notFound("Negocio no encontrado.");
  }

  return business;
};

const optimizeImage = async (kind: ImageKind, buffer: Buffer) => {
  const pipeline = sharp(buffer);
  const metadata = await pipeline.metadata();

  if (!metadata.width || !metadata.height) {
    throw CustomError.badRequest("No se pudo leer la imagen.");
  }

  if (kind === "logo") {
    return pipeline.resize(512, 512, { fit: "cover", position: "centre" }).webp({ quality: 82 }).toBuffer();
  }

  if (kind === "banner") {
    return pipeline.resize(1600, 600, { fit: "cover", position: "centre" }).webp({ quality: 84 }).toBuffer();
  }

  return pipeline.resize({ width: 1200, withoutEnlargement: false }).webp({ quality: 86 }).toBuffer();
};

export const uploadBusinessImage = async (params: {
  businessId: string;
  userBusinessId?: string;
  kind: ImageKind;
  page?: number;
  mimeType: string;
  size: number;
  buffer: Buffer;
}) => {
  const { businessId, userBusinessId, kind, page, mimeType, size, buffer } = params;

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw CustomError.badRequest("Solo se permiten imagenes JPEG, PNG o WebP.");
  }

  if (size > MAX_BYTES[kind]) {
    throw CustomError.badRequest(`La imagen excede el limite de ${kind === "logo" ? "2 MB" : "5 MB"}.`);
  }

  if (kind === "menu" && (!page || page < 1 || page > 3)) {
    throw CustomError.badRequest("La carta puede tener como maximo 3 paginas.");
  }

  const business = await ensureOwnerBusiness(businessId, userBusinessId);
  const optimized = await optimizeImage(kind, buffer);
  const storage = ImageStorageFactory.create();

  const key =
    kind === "menu"
      ? `businesses/${businessId}/menu/page-${String(page).padStart(3, "0")}`
      : `businesses/${businessId}/branding/${kind}`;

  const url = await storage.upload(key, optimized, "image/webp");

  if (kind === "logo") {
    await prisma.business.update({
      where: { business_id: business.business_id },
      data: { logo_url: url },
    });
  } else if (kind === "banner") {
    await prisma.business.update({
      where: { business_id: business.business_id },
      data: { banner_url: url },
    });
  } else {
    const menuUrls = parseMenuUrls(business.menu_url);
    menuUrls[page! - 1] = url;
    await prisma.business.update({
      where: { business_id: business.business_id },
      data: { menu_url: JSON.stringify(menuUrls.filter(Boolean)) },
    });
  }

  return { kind, page: kind === "menu" ? page : undefined, url };
};

export const deleteBusinessImage = async (params: {
  businessId: string;
  userBusinessId?: string;
  kind: "logo" | "banner" | "menu";
  page?: number;
}) => {
  const { businessId, userBusinessId, kind, page } = params;
  const business = await ensureOwnerBusiness(businessId, userBusinessId);

  if (kind === "menu" && (!page || page < 1 || page > 3)) {
    throw CustomError.badRequest("La carta puede tener como maximo 3 paginas.");
  }

  const storage = ImageStorageFactory.create();
  const key =
    kind === "menu"
      ? `businesses/${businessId}/menu/page-${String(page).padStart(3, "0")}`
      : `businesses/${businessId}/branding/${kind}`;

  await storage.delete(key);

  if (kind === "logo") {
    await prisma.business.update({ where: { business_id: businessId }, data: { logo_url: null } });
  } else if (kind === "banner") {
    await prisma.business.update({ where: { business_id: businessId }, data: { banner_url: null } });
  } else {
    const menuUrls = parseMenuUrls(business.menu_url);
    menuUrls.splice(page! - 1, 1);
    await prisma.business.update({
      where: { business_id: businessId },
      data: { menu_url: menuUrls.length ? JSON.stringify(menuUrls) : null },
    });
  }

  return { kind, page: kind === "menu" ? page : undefined };
};
