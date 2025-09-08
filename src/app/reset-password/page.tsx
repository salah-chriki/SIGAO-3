'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, KeyRound, Eye, EyeOff } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function ResetPasswordPage() {
    const router = useRouter();
    const { token, user } = useAuthStore();
    const { toast } = useToast();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isPending, setIsPending] = useState(false);

    // Redirect to login if not authenticated
    useEffect(() => {
        if (!token) {
            router.replace('/login');
        }
    }, [token, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        
        if (newPassword !== confirmPassword) {
            setError('Les mots de passe ne correspondent pas');
            return;
        }
        
        if (newPassword.length < 6) {
            setError('Le mot de passe doit contenir au moins 6 caractères');
            return;
        }
        
        setIsPending(true);
        
        try {
            const response = await fetch('/api/auth/change-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({
                    currentPassword,
                    newPassword,
                }),
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Échec de la réinitialisation du mot de passe');
            }
            
            toast({
                title: 'Succès',
                description: 'Votre mot de passe a été mis à jour avec succès',
            });
            
            // Redirect to dashboard after successful password change
            // Add a small delay to ensure the toast is visible before redirecting
            setTimeout(() => {
                router.push('/dashboard'); // Redirect to dashboard as per Post-Password Change Redirection Behavior standard
            }, 1500);
        } catch (err) {
            console.error('Password change error:', err);
            setError(err instanceof Error ? err.message : 'Une erreur inconnue est survenue');
        } finally {
            setIsPending(false);
        }
    };

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
            <div className="w-full max-w-md">
                <Card className="shadow-2xl border-primary/20">
                    <CardHeader className="text-center">
                        <KeyRound className="mx-auto h-12 w-12 text-primary" />
                        <CardTitle className="font-headline text-3xl mt-4 text-primary">Réinitialisation du mot de passe</CardTitle>
                        <CardDescription>Veuillez saisir votre mot de passe actuel et un nouveau mot de passe</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-6">
                        <form onSubmit={handleSubmit} className="space-y-6">
                            {error && (
                                <Alert variant="destructive">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertTitle>Erreur</AlertTitle>
                                    <AlertDescription>{error}</AlertDescription>
                                </Alert>
                            )}
                            
                            <div className="space-y-2">
                                <Label htmlFor="currentPassword">Mot de passe actuel</Label>
                                <div className="relative">
                                    <Input 
                                        id="currentPassword" 
                                        type={showCurrentPassword ? 'text' : 'password'}
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        required 
                                        disabled={isPending} 
                                        className="pr-10"
                                    />
                                    <Button 
                                        type="button" 
                                        variant="ghost" 
                                        size="icon" 
                                        className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                        disabled={isPending}
                                        aria-label={showCurrentPassword ? "Cacher le mot de passe" : "Afficher le mot de passe"}
                                    >
                                        {showCurrentPassword ? <EyeOff className="text-foreground" /> : <Eye className="text-foreground" />}
                                    </Button>
                                </div>
                            </div>
                            
                            <div className="space-y-2">
                                <Label htmlFor="newPassword">Nouveau mot de passe</Label>
                                <div className="relative">
                                    <Input 
                                        id="newPassword" 
                                        type={showNewPassword ? 'text' : 'password'}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        required 
                                        disabled={isPending} 
                                        className="pr-10"
                                    />
                                    <Button 
                                        type="button" 
                                        variant="ghost" 
                                        size="icon" 
                                        className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                                        onClick={() => setShowNewPassword(!showNewPassword)}
                                        disabled={isPending}
                                        aria-label={showNewPassword ? "Cacher le mot de passe" : "Afficher le mot de passe"}
                                    >
                                        {showNewPassword ? <EyeOff className="text-foreground" /> : <Eye className="text-foreground" />}
                                    </Button>
                                </div>
                            </div>
                            
                            <div className="space-y-2">
                                <Label htmlFor="confirmPassword">Confirmer le nouveau mot de passe</Label>
                                <div className="relative">
                                    <Input 
                                        id="confirmPassword" 
                                        type={showConfirmPassword ? 'text' : 'password'}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        required 
                                        disabled={isPending} 
                                        className="pr-10"
                                    />
                                    <Button 
                                        type="button" 
                                        variant="ghost" 
                                        size="icon" 
                                        className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                        disabled={isPending}
                                        aria-label={showConfirmPassword ? "Cacher le mot de passe" : "Afficher le mot de passe"}
                                    >
                                        {showConfirmPassword ? <EyeOff className="text-foreground" /> : <Eye className="text-foreground" />}
                                    </Button>
                                </div>
                            </div>
                            
                            <Button type="submit" className="w-full" loading={isPending}>
                                Mettre à jour le mot de passe
                            </Button>
                        </form>
                    </CardContent>
                    <CardFooter className="flex flex-col gap-2">
                        <p className="text-sm text-muted-foreground text-center">
                            Vous serez redirigé vers le tableau de bord après la mise à jour
                        </p>
                    </CardFooter>
                </Card>
            </div>
        </div>
    );
}