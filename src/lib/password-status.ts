'use server';

import { cookies } from 'next/headers';
import { getApiBaseUrl } from './api-config';

interface PasswordStatusResponse {
    passwordLastChanged: string | null;
    daysUntilExpiration: number;
    isExpired: boolean;
    needsChange: boolean;
    warning: boolean;
}

export async function getPasswordStatus(): Promise<PasswordStatusResponse | null> {
    try {
        const token = (await cookies()).get('token')?.value;
        if (!token) {
            return null;
        }

        const API_URL = getApiBaseUrl();
        const response = await fetch(`${API_URL}/auth/password-status`, {
            headers: {
                'Authorization': `Bearer ${token}`,
            },
            cache: 'no-store'
        });

        if (!response.ok) {
            return null;
        }

        const data = await response.json();
        return {
            passwordLastChanged: data.passwordLastChanged,
            daysUntilExpiration: data.daysUntilExpiration,
            isExpired: data.isExpired,
            needsChange: data.needsChange,
            warning: data.warning,
        };
    } catch (error) {
        console.error('Error fetching password status:', error);
        return null;
    }
}