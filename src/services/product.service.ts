import { prisma } from "../config/prisma";
import { CustomError } from "../utils/errors/custom.errors";

type CreateProductParams = {
  business_id: string;
  name: string;
  description: string;
  current_price: number;
  sub_category_id: string;
};

const createProduct = async (data: CreateProductParams) => {
  if (!data.name || data.name.trim() === "") {
    throw CustomError.badRequest("El nombre del producto es obligatorio.");
  }

  if (!data.description || data.description.trim() === "") {
    throw CustomError.badRequest("La descripcion del producto es obligatoria.");
  }

  return await prisma.product.create({
    data: {
      business_id: data.business_id,
      sub_category_id: data.sub_category_id,
      name: data.name,
      description: data.description,
      current_price: data.current_price,
    },
  });
};

type GetAllProductParams = {
  businessId: string | null;
  offset: number;
  limit: number;
  name?: string;
};

const getAllProducts = async (params: GetAllProductParams) => {
  const where: any = {
    business_id: params.businessId,
    active: true,
  };

  if (params.name) {
    where.name = {
      contains: params.name,
      mode: "insensitive",
    };
  }

  const products = await prisma.product.findMany({
    where,
    skip: params.offset,
    take: params.limit,
  });

  const total = await prisma.product.count({
    where,
  });

  return {
    data: products,
    total,
  };
};

type UpdateProductParams = {
  name: string;
  description: string;
  current_price: number;
  sub_category_id: string;
  businessId: string;
};

const updateProduct = async (product_id: string, data: UpdateProductParams) => {
  if (!data.name || data.name.trim() === "") {
    throw CustomError.badRequest("El nombre del producto es obligatorio.");
  }

  if (!data.description || data.description.trim() === "") {
    throw CustomError.badRequest("La descripcion del producto es obligatoria.");
  }

  if (!data.businessId || data.businessId.trim() === "") {
    throw CustomError.badRequest(
      "No tiene permisos para realizar esta acción.",
    );
  }

  if(!data.sub_category_id || data.sub_category_id.trim() ==="") {
    throw CustomError.badRequest("La subcategoria del producto es obligatoria.");
  }

  const product = await prisma.product.update({
    where: { product_id, business_id: data.businessId },
    data: {
      name: data.name,
      description: data.description,
      current_price: data.current_price,
      sub_category_id: data.sub_category_id,
    },
  });

  return product;
};

const getProductById = async (product_id: string) => {
  const product = await prisma.product.findFirst({
    where: {
      product_id,
      active: true,
    },
  });

  if (!product) {
    throw CustomError.notFound("Producto no encontrado.");
  }

  return product;
};

const getProductsByBusiness = async (businessId: string) => {
  const products = await prisma.product.findMany({
    where: {
      business_id: businessId,
      active: true,
    },
  });

  return products;
};

type ProductSortField = "name" | "price" | "rating";
type SortDirection = "asc" | "desc";

type GetExploreProductsParams = {
  offset: number;
  limit: number;
  category?: string;
  business?: string;
  name?: string;
  minPrice?: string;
  maxPrice?: string;
  rating?: string;
  available?: string;
  sortBy?: ProductSortField;
  sortOrder?: SortDirection;  
};
const getExploreProducts = async (params: GetExploreProductsParams) => {
  const where: any = {
    active: true,
  };

  if (params.business) {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (uuidPattern.test(params.business)) {
      where.business_id = params.business;
    }
  }

  if (params.name) {
    where.OR = [
      {
        name: {
          contains: params.name,
          mode: "insensitive",
        }
      },
      {
        subCategories: {
          name: {
            contains: params.name,
            mode: "insensitive",
          }
        }
      }
    ]
  }

  if (params.category && params.category !== "all") {
    where.subCategories = {
      category: {
        name: {
          contains: params.category,
          mode: "insensitive",
        }
      }
    };
  }

  if (params.minPrice) {
    where.current_price = {
      gte: parseFloat(params.minPrice),
    };
  }

  if (params.maxPrice) {
    where.current_price = {
      ...where.current_price,
      lte: parseFloat(params.maxPrice),
    };
  }

  if (params.rating) {
    where.productRatings = {
      some: {
        score: {
          gte: parseFloat(params.rating),
        }
      }
    };
  }

  // if (params.available) {
  //   where.available = params.available === "true";
  // }

  let products;
  if (params.sortBy === "rating") {
    const matchingProducts = await prisma.product.findMany({
      where,
      select: { product_id: true },
    });

    const matchingProductIds = matchingProducts.map(
      (product) => product.product_id,
    );

    const ratingsByProduct = await prisma.productRating.groupBy({
      by: ["product_id"],
      where: { product_id: { in: matchingProductIds } },
      _avg: { score: true },
      orderBy: {
        _avg: { score: params.sortOrder || "asc" },
      },
    });

    const ratedProductIds = new Set(
      ratingsByProduct.map((rating) => rating.product_id),
    );

    const orderedProductIds = [
      ...ratingsByProduct.map((rating) => rating.product_id),
      ...matchingProductIds.filter((id) => !ratedProductIds.has(id)),
    ];

    const pageProductIds = orderedProductIds.slice(
      params.offset,
      params.offset + params.limit,
    );

    const productsById = await prisma.product.findMany({
      include: {
        productRatings: {
          select: { score: true },
        },
        subCategories: {
          include: {
            category: {
              select: { name: true },
            },
          },
        },
      },
      where: {
        ...where,
        product_id: { in: pageProductIds },
      },
    });

    const productsByIdMap = new Map(
      productsById.map((product) => [product.product_id, product]),
    );

    products = pageProductIds.flatMap((id) => {
      const product = productsByIdMap.get(id);
      return product ? [product] : [];
    });
  } else {
    const orderBy: any = {};
    if (params.sortBy) {
      const sortFieldMap: Record<Exclude<ProductSortField, "rating">, string> =
        {
          price: "current_price",
          name: "name",
        };
      orderBy[sortFieldMap[params.sortBy]] = params.sortOrder || "asc";
    }

    products = await prisma.product.findMany({
      include: {
        productRatings: {
          select: { score: true },
        },
        subCategories: {
          include: {
            category: {
              select: {
                name: true,
              }
            }
          }
        }        
      },
      where,
      skip: params.offset,
      take: params.limit,
      orderBy: Object.keys(orderBy).length > 0 ? orderBy : undefined,
    });
  }

  const total = await prisma.product.count({
    where,
  });

  return {
    data: products.map(product => ({
      product_id: product.product_id,
      business_id: product.business_id,
      name: product.name,
      image: product.image,
      description: product.description,
      current_price: product.current_price,
      sub_category_id: product.sub_category_id,
      rating: product.productRatings.length > 0 
        ? product.productRatings.reduce((acc, r) => acc + r.score, 0) / product.productRatings.length : null,
      category: product.subCategories?.category?.name || null,
    })),
    total,
  };
}

export default {
  createProduct,
  getAllProducts,
  updateProduct,
  getProductById,
  getProductsByBusiness,
  getExploreProducts,
};
