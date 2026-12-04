import express from "express";
import { stylistChat, stylistStatus } from "../controllers/stylistController.js";
import validate from "../middleware/validate.js";
import { stylistChatSchema } from "../validation/schemas.js";

// The AI stylist. Open to guests as well as signed-in shoppers; both are rate limited.
const stylistRouter = express.Router();

stylistRouter.get("/status", stylistStatus);
stylistRouter.post("/chat", validate(stylistChatSchema), stylistChat);

export default stylistRouter;
