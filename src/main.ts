import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { JsonLogger } from "./services/json-logger.service.js";

async function bootstrap() {
    const app = await NestFactory.create(AppModule, {
        logger: new JsonLogger(),
    });
    await app.listen(3000);
}
await bootstrap();
