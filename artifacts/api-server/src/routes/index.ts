import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storeRouter from "./store";
import guestOrdersRouter from "./guest-orders";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storeRouter);
router.use(guestOrdersRouter);

export default router;
