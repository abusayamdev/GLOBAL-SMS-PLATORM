import express from "express";
import { fileURLToPath } from "node:url";

const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

app.get("/api/v1/health", (_request, response) => {
  response.status(200).json({
    data: {
      status: "ok"
    }
  });
});

app.use((error, _request, response, _next) => {
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  response.status(status).json({
    error: {
      code: status === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
      message: status === 500 ? "An unexpected error occurred" : error.message
    }
  });
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`API listening on port ${port}`);
  });
}

export default app;