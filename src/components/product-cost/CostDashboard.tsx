'use client';

import { DashboardClient } from './DashboardClient';

interface Props {
    onMessage: (msg: string) => void;
    permissions: any;
}

export function CostDashboard({ onMessage }: Props) {
    return <DashboardClient onMessage={onMessage} />;
}
