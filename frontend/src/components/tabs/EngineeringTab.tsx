import { StatRow } from "@/components/StatRow";
import { ResponseTimeChart, ThroughputChart, ErrorRateChart } from "@/components/charts/TimeSeriesCharts";
import { EndpointTable } from "@/components/EndpointTable";
import { StageBreakdownTable } from "@/components/StageBreakdownTable";
import { TestConfigCard } from "@/components/TestConfigCard";
import { SlowestEndpointsChart } from "@/components/charts/SlowestEndpointsChart";
import { PayloadScatter } from "@/components/charts/PayloadScatter";

export function EngineeringTab() {
    return (
        <div className="space-y-4">
            <TestConfigCard />
            <StatRow />
            <StageBreakdownTable />
            <ResponseTimeChart />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ThroughputChart />
                <ErrorRateChart />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <SlowestEndpointsChart />
                <PayloadScatter />
            </div>
            <EndpointTable />
        </div>
    );
}
