import { EndpointTable } from "@/components/EndpointTable";
import { EndpointHeatmap } from "@/components/charts/EndpointHeatmap";
import { SlowestEndpointsChart } from "@/components/charts/SlowestEndpointsChart";
import { StatusCodeBars } from "@/components/charts/StatusCodeBars";
import { PayloadScatter } from "@/components/charts/PayloadScatter";

export function ApiTab() {
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <SlowestEndpointsChart />
                <StatusCodeBars />
            </div>
            <EndpointHeatmap />
            <PayloadScatter />
            <EndpointTable section="api" />
        </div>
    );
}
