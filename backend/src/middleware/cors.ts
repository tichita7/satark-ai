import cors, { type CorsOptions } from "cors";
import { env } from "../config/env";

const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser clients (e.g., curl, health checks) without an Origin header
    if (!origin) {
      callback(null, true);
      return;
    }

    if (env.corsOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin ${origin} is not allowed by CORS policy`));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: false,
  maxAge: 600,
};

export const corsMiddleware = cors(corsOptions);
