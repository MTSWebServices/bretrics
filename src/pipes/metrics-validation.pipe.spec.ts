import { BadRequestException } from "@nestjs/common";
import { loadConfig } from "../config.js";
import { MetricsValidationPipe } from "./metrics-validation.pipe.js";

describe("MetricsValidationPipe", () => {
    const pipe = new MetricsValidationPipe(loadConfig({}));

    it("normalizes scalar and labeled observations", () => {
        expect(
            pipe.transform({
                a: 0,
                b: { value: -1 },
                c: { value: 2, labels: { path: 3, device_type: "" } },
            }),
        ).toEqual([
            { name: "a", value: 0, labels: {} },
            { name: "b", value: -1, labels: {} },
            { name: "c", value: 2, labels: { path: "3" } },
        ]);
    });

    it.each(
        [
            null,
            {},
            [1, 2],
            { "not valid": 1 },
            { a: NaN },
            { a: "1" },
            { a: null },
            { a: { value: Infinity } },
            { a: { value: 0, labels: null } },
            { a: { value: 0, labels: [] } },
            { a: { value: 1, labels: { route: "/" } } },
            { a: { value: 2, labels: { path: {} } } },
            { a: { value: 2, labels: { path: "a|b" } } },
        ].map((body) => ({ body })),
    )("rejects invalid input $body", ({ body }) => {
        expect(() => pipe.transform(body)).toThrow(BadRequestException);
    });
});
