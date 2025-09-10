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

export default function LoginForm() {
    const router = useRouter();
    const { login, token } = useAuthStore();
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
                setError(err instanceof Error ? err.message : 'Une erreur inconnue est survenue.');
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
                        <Alert variant="destructive">
                            <AlertCircle className="h-4 w-4" />
                            <AlertTitle>Erreur de connexion</AlertTitle>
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
                    <Button type="submit" className="w-full" variant="default" loading={isPending}>
                        <LogIn className="mr-2 h-4 w-4" />
                        Se connecter
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}