import cors from "cors";
import dotenv from "dotenv";
import express from "express";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "golf-charity-api",
    timestamp: new Date().toISOString(),
  });
});

app.listen(port, () => {
  console.log(`API listening on port ${port}`);
});
