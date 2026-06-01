import { Router, type IRouter } from "express";
import healthRouter from "./health";
import dashboardRouter from "./dashboard";
import projectsRouter from "./projects";
import elementsRouter from "./elements";
import reinforcementRouter from "./reinforcement";
import bbsRouter from "./bbs";
import liftingRouter from "./lifting";
import embeddedItemsRouter from "./embedded-items";
import aiRouter from "./ai";
import transportRouter from "./transport";
import drawingRecognitionRouter from "./drawing-recognition";
import settingsRouter from "./settings";

const router: IRouter = Router();

router.use(healthRouter);
router.use(dashboardRouter);
router.use(projectsRouter);
router.use(elementsRouter);
router.use(reinforcementRouter);
router.use(bbsRouter);
router.use(liftingRouter);
router.use(embeddedItemsRouter);
router.use(aiRouter);
router.use(transportRouter);
router.use(drawingRecognitionRouter);
router.use(settingsRouter);

export default router;
