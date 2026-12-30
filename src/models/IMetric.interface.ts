export interface IMetric {
    name: string;
    value: number;
    labels: Record<string, string>;
}
