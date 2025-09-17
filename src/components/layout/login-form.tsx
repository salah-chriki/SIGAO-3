'use client';

import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FileCode2, LogIn, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { getApiBaseUrl } from '@/lib/api-config';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import Link from 'next/link';
import { categorizeError } from '@/lib/error-handling';

export default function LoginForm() {
    const router = useRouter();
    const { login, token } = useAuthStore();
    const { toast } = useToast();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
            try {
                await login({ email, password });
                // The login function now handles redirection to reset-password if needed
                // If we reach this point, the password is not expired, so we can go to dashboard
                router.push('/dashboard');
            } catch (err) {
                // Handle special case for expired password redirect
                if (err instanceof Error && err.message === "PASSWORD_EXPIRED_REDIRECT") {
                    // Redirect is already handled by the auth store, do nothing
                    return;
                }
                
                console.error('Login error:', err);
                
                // Use the centralized error handling system
                const errorDetails = categorizeError(err);
                const errorMessage = errorDetails.userMessage;
                
                setError(errorMessage);
                
                // Show toast notification for additional feedback
                toast({
                    variant: "destructive",
                    title: "Échec de la connexion",
                    description: errorMessage,
                    action: (
                        <ToastAction 
                            altText="Réessayer" 
                            onClick={() => {
                                const form = e.target as HTMLFormElement;
                                if (form) {
                                    handleLogin({ ...e, target: form } as unknown as React.FormEvent);
                                }
                            }}
                        >
                            Réessayer
                        </ToastAction>
                    ),
                });
            }
        });
    };

    return (
        <Card className="shadow-2xl border-primary/20">
            <CardHeader className="text-center">
                <FileCode2 className="mx-auto h-12 w-12 text-primary" />
                <CardTitle className="font-headline text-3xl mt-4 text-primary">SIGAO</CardTitle>
                <CardDescription>Système Informatique de Gestion d'Appels d'Offres</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
                <form onSubmit={handleLogin} className="space-y-6">
                    {error && (
                        <Alert variant="destructive" className="animate-in fade-in-50">
                            <AlertCircle className="h-4 w-4" />
                            <AlertTitle>Échec de la connexion</AlertTitle>
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                    <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <Input 
                            id="email" 
                            type="email" 
                            placeholder="utilisateur@xcompany.gov.ma" 
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required 
                            disabled={isPending} 
                            aria-describedby={error ? "email-error" : undefined}
                        />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="password">Mot de passe</Label>
                        <div className="relative">
                            <Input 
                                id="password" 
                                type={showPassword ? 'text' : 'password'} 
                                placeholder="********"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required 
                                disabled={isPending} 
                                className="pr-10"
                                aria-describedby={error ? "password-error" : undefined}
                            />
                            <Button 
                                type="button" 
                                variant="ghost" 
                                size="icon" 
                                className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                                onClick={() => setShowPassword(!showPassword)}
                                disabled={isPending}
                                aria-label={showPassword ? "Cacher le mot de passe" : "Afficher le mot de passe"}
                            >
                                {showPassword ? <EyeOff className="text-foreground" /> : <Eye className="text-foreground" />}
                            </Button>
                        </div>
                    </div>
                    <Button 
                        type="submit" 
                        className="w-full" 
                        variant="default" 
                        loading={isPending}
                        disabled={isPending || !email || !password}
                    >
                        <LogIn className="mr-2 h-4 w-4" />
                        Se connecter
                    </Button>
                </form>
            </CardContent>
            <CardFooter className="flex flex-col items-center justify-center pt-4 border-t">
                <div className="w-full flex flex-col gap-2">
                    <Link 
                        href="/forgot-password" 
                        className="text-sm text-primary hover:underline text-center"
                    >
                        Mot de passe oublié ?
                    </Link>
                    <p className="text-sm text-muted-foreground text-center">
                        En cas de problème de connexion, veuillez contacter votre administrateur système.
                    </p>
                </div>
            </CardFooter>
        </Card>
    );
}