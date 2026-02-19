
'use client';

import { ProcessOverviewTable } from '@/components/admin/process-overview-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { withAuth } from '@/hooks/withAuth';
import { Network } from 'lucide-react';

function ProcessOverviewPage() {
    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <Network className="w-8 h-8 text-primary" />
                        <div>
                            <CardTitle>Suivi des Processus</CardTitle>
                            <CardDescription>
                                Vue d'ensemble en temps réel de tous les appels d’offres à travers les différentes étapes du cycle de vie, regroupés par direction et division.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <ProcessOverviewTable />
                </CardContent>
            </Card>
        </div>
    );
}

export default withAuth(ProcessOverviewPage, ['Admin', 'SM', 'Consultant']);
