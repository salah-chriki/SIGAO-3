'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { getApiBaseUrl } from '@/lib/api-config';

export function usePasswordStatus() {
    const router = useRouter();
    const { token, isAuthenticated } = useAuthStore();
    
    useEffect(() => {
        const checkPasswordStatus = async () => {
            if (!isAuthenticated || !token) return;
            
            try {
                const API_URL = getApiBaseUrl();
                const response = await fetch(`${API_URL}/auth/password-status`, {
                    headers: { 'Authorization': `Bearer ${token}` },
                });
                
                if (response.ok) {
                    const passwordStatus = await response.json();
                    if (passwordStatus.needsChange && window.location.pathname !== '/change-password') {
                        router.push('/change-password');
                    }
                }
            } catch (error) {
                console.warn("Failed to check password status:", error);
            }
        };
        
        checkPasswordStatus();
    }, [token, isAuthenticated, router]);
}