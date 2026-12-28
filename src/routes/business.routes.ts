import { Router } from "express";
import { businessController } from "../controllers/business.controller";
import auth from "../middlewares/auth.middleware";
import multer from "multer";

export const businessRoutes = () => {
  const router = Router();
  const controller = businessController;
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  router.get("/check-user", controller.checkUserEmail);
  router.get("/explore", controller.getExploreBusiness);
  router.post("/register", controller.registerBusiness);
  router.post("/invite-user", auth.validateJWT, controller.inviteUser);

  router.post("/:business_id/images/logo", auth.validateJWT, upload.single("image"), controller.uploadLogo);
  router.post("/:business_id/images/banner", auth.validateJWT, upload.single("image"), controller.uploadBanner);
  router.post("/:business_id/images/menu/:page", auth.validateJWT, upload.single("image"), controller.uploadMenuPage);
  router.delete("/:business_id/images/logo", auth.validateJWT, controller.deleteLogo);
  router.delete("/:business_id/images/banner", auth.validateJWT, controller.deleteBanner);
  router.delete("/:business_id/images/menu/:page", auth.validateJWT, controller.deleteMenuPage);
  
  router.get("/users", auth.validateJWT, controller.getBusinessUsers)
  router.patch("/users/:business_user_id", auth.validateJWT, controller.updateBusinessUserRole);

  router.route("/")
    .get(controller.getAllBusinesses)
    .post(controller.createBusiness);

  router.route("/:business_id")
    .get(controller.getBusinessById)
    .patch(auth.validateJWT, controller.updateBusiness)
    .delete(auth.validateJWT, controller.deleteBusiness);

  return router;
};
