import { ConsoleLogger } from "@nestjs/common";

export class JsonLogger extends ConsoleLogger {
    constructor() {
        super("bretrics", {
            json: true,
            redact: ["authorization", "cookie", "password", "token"],
        });
    }
}
