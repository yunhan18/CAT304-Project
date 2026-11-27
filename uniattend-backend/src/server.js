import { app } from "./api.js";
const port = Number(process.env.PORT || 8000);
app.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log(`UniAttend Firebase API: http://127.0.0.1:${port}`),
);
