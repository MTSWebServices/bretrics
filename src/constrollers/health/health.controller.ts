import {
    Controller,
    Get,
    ServiceUnavailableException,
    type OnModuleDestroy,
} from "@nestjs/common";

@Controller("health")
export class HealthController implements OnModuleDestroy {
    private stopping = false;

    @Get("live")
    live() {
        return { status: "ok" };
    }

    @Get("ready")
    ready() {
        if (this.stopping)
            throw new ServiceUnavailableException("Shutting down");
        return { status: "ok" };
    }

    onModuleDestroy() {
        this.stopping = true;
    }
}
