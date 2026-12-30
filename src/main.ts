import { createApp } from "./app.js";
import { CONFIG, type AppConfig } from "./config.js";

const app = await createApp();
await app.listen(app.get<AppConfig>(CONFIG).port);
