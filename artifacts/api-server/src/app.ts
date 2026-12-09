import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { guestRequestLogProjection } from "./lib/guest-security";

const app: Express = express();
// Ignore forwarded headers from untrusted request sources. Public origins and
// secure-cookie behavior are configured explicitly by the application.
app.set("trust proxy", false);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return guestRequestLogProjection(req);
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
