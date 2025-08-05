
'use client';

import { useState } from 'react';
import type { Project } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { generateContract } from '@/ai/flows/generate-contract';
import { Wand2, Loader2, Copy } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { PROJECT_STAGES } from '@/lib/organization';

interface GenerateContractFormProps {
  project: Project;
}

const CONTRACT_TEMPLATE = `
CONTRAT DE PRESTATION DE SERVICES
NUMERO D'APPEL D'OFFRE: {{project_id}}

ENTRE: 
L'Office X, ci-après dénommé "Le Maître d'Ouvrage",

ET: 
{{awarded_company_name}}, ci-après dénommé "Le Prestataire".

OBJET DU CONTRAT: 
Le présent contrat a pour objet la réalisation des prestations relatives à : "{{project_title}}".

MONTANT DU CONTRAT: 
Le montant total du contrat est fixé à {{contract_amount}} MAD (Hors Taxes).

DURÉE D'EXÉCUTION: 
La durée d'exécution des prestations est de {{contract_duration}}.

[... Le reste des clauses, conditions, et articles du contrat ...]
`;

export function GenerateContractForm({ project }: GenerateContractFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [generatedContract, setGeneratedContract] = useState(project.contract?.content || '');
  const { toast } = useToast();
  
  const awardedBid = project.bids?.find(b => b.id === project.awardedBidId);

  const handleCopyToClipboard = () => {
    navigator.clipboard.writeText(generatedContract);
    toast({ title: "Copié!", description: "Le texte du contrat a été copié dans le presse-papiers." });
  }

  const handleGenerate = async () => {
    setIsLoading(true);
    try {
      if (!awardedBid) {
        throw new Error("Aucun soumissionnaire n'a été retenu pour ce projet.");
      }

      const awardedInformation = `
        - project_id: ${project.id}
        - awarded_company_name: ${awardedBid.companyName}
        - project_title: ${project.name}
        - contract_amount: ${awardedBid.amount.toLocaleString('fr-FR')}
        - contract_duration: ${awardedBid.executionTimeframe}
      `;

      const result = await generateContract({
        template: CONTRACT_TEMPLATE,
        awardedInformation,
      });

      if (result.contract) {
        setGeneratedContract(result.contract);
        toast({ title: "Succès", description: "Le brouillon du contrat a été généré avec succès." });
      } else {
        throw new Error("L'IA n'a pas réussi à générer le contrat.");
      }
    } catch (error) {
      console.error(error);
      toast({
        variant: "destructive",
        title: "Erreur",
        description: error instanceof Error ? error.message : "Une erreur inconnue est survenue.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!awardedBid) {
    return (
        <Alert variant="destructive">
            <AlertTitle>Action impossible</AlertTitle>
            <AlertDescription>
            Un attributaire doit être sélectionné à l'étape "Attribution" avant de pouvoir générer un contrat.
            </AlertDescription>
        </Alert>
    );
  }
  
  if (project.stage !== PROJECT_STAGES.CONTRACTING && project.stage !== PROJECT_STAGES.EXECUTION && project.stage !== PROJECT_STAGES.LIQUIDATION && project.stage !== PROJECT_STAGES.CLOSED) {
    return <Alert>
        <AlertTitle>En attente</AlertTitle>
        <AlertDescription>Le contrat pourra être généré lorsque le projet atteindra l'étape de "Contractualisation".</AlertDescription>
    </Alert>
  }


  return (
    <div className="space-y-6">
        <div className="space-y-2">
            <h3 className="text-lg font-semibold">Générer un Brouillon de Contrat avec l'IA</h3>
            <p className="text-sm text-muted-foreground">
                Utilisez l'IA pour générer un brouillon de contrat basé sur un modèle et les informations d'attribution du projet.
            </p>
        </div>

        <Button onClick={handleGenerate} disabled={isLoading}>
            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
            {generatedContract ? 'Régénérer le Contrat' : 'Générer le Contrat'}
        </Button>
      
        {generatedContract && (
            <Card className="relative">
                <Button variant="ghost" size="icon" className="absolute top-4 right-4" onClick={handleCopyToClipboard}>
                    <Copy className="h-4 w-4" />
                </Button>
                <CardHeader>
                    <CardTitle>Brouillon de Contrat Généré</CardTitle>
                    <CardDescription>Révisez le brouillon ci-dessous. Vous pouvez le copier et le modifier au besoin.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Textarea value={generatedContract} readOnly rows={20} className="font-code bg-muted/50" />
                </CardContent>
            </Card>
        )}
    </div>
  );
}
