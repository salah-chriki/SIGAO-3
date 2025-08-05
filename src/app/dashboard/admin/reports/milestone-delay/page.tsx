
'use client';

import { redirect } from 'next/navigation';
import { useEffect } from 'react';

export default function MilestoneDelayRedirect() {
    useEffect(() => {
        redirect('/dashboard/admin/reports');
    }, []);

    return null;
}
