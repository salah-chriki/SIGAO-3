/**
 * Debug utilities for API requests
 */

/**
 * Debug function to log request details before sending
 */
export function debugRequest(url: string, options: RequestInit) {
  console.log('=== DEBUG REQUEST ===');
  console.log('URL:', url);
  console.log('Method:', options.method || 'GET');
  console.log('Headers:', Object.fromEntries(new Headers(options.headers || {})));
  
  if (options.body) {
    try {
      const body = JSON.parse(options.body.toString());
      console.log('Body:', body);
    } catch (e) {
      console.log('Body (raw):', options.body);
    }
  }
  
  console.log('====================');
}

/**
 * Debug function to log response details
 */
export async function debugResponse(response: Response) {
  console.log('=== DEBUG RESPONSE ===');
  console.log('Status:', response.status);
  console.log('Status Text:', response.statusText);
  console.log('Headers:', Object.fromEntries(response.headers));
  
  try {
    const text = await response.clone().text();
    try {
      const json = JSON.parse(text);
      console.log('Body (JSON):', json);
    } catch (e) {
      console.log('Body (text):', text);
    }
  } catch (e) {
    console.log('Could not read response body');
  }
  
  console.log('=====================');
}