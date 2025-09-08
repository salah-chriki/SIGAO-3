import { NextRequest } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export async function POST(request: NextRequest) {
    try {
        const token = request.headers.get('authorization')?.split(' ')[1];
        if (!token) {
            return new Response(
                JSON.stringify({ message: 'Unauthorized' }), 
                { status: 401, headers: { 'Content-Type': 'application/json' } }
            );
        }

        const body = await request.json();
        
        const API_URL = getApiBaseUrl();
        const response = await fetch(`${API_URL}/auth/change-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            const errorData = await response.text();
            try {
                const parsedError = JSON.parse(errorData);
                return new Response(
                    JSON.stringify({ message: parsedError.message || 'Failed to change password' }), 
                    { status: response.status, headers: { 'Content-Type': 'application/json' } }
                );
            } catch {
                return new Response(
                    JSON.stringify({ message: 'Failed to change password' }), 
                    { status: response.status, headers: { 'Content-Type': 'application/json' } }
                );
            }
        }

        const data = await response.json();
        return new Response(JSON.stringify(data), { 
            status: 200, 
            headers: { 'Content-Type': 'application/json' } 
        });
    } catch (error) {
        console.error('Error changing password:', error);
        return new Response(
            JSON.stringify({ message: 'An unexpected error occurred' }), 
            { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
    }
}