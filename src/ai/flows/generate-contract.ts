
'use server';
/**
 * @fileOverview Un agent IA de génération de contrats.
 *
 * - generateContract - Une fonction qui gère le processus de génération de contrat.
 * - GenerateContractInput - Le type d'entrée pour la fonction generateContract.
 * - GenerateContractOutput - Le type de retour pour la fonction generateContract.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateContractInputSchema = z.object({
  template: z.string().describe('Le modèle de contrat à utiliser.'),
  awardedInformation: z
    .string()
    .describe("Les informations sur l'attributaire pour remplir le modèle."),
});
export type GenerateContractInput = z.infer<typeof GenerateContractInputSchema>;

const GenerateContractOutputSchema = z.object({
  contract: z.string().describe('Le contrat généré.'),
});
export type GenerateContractOutput = z.infer<typeof GenerateContractOutputSchema>;

export async function generateContract(input: GenerateContractInput): Promise<GenerateContractOutput> {
  return generateContractFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateContractPrompt',
  input: {schema: GenerateContractInputSchema},
  output: {schema: GenerateContractOutputSchema},
  prompt: `Vous êtes un expert en génération de contrats. Vous utiliserez le modèle de contrat fourni et les informations sur l'attributaire pour générer un projet de contrat.

Modèle:
{{template}}

Informations sur l'attributaire:
{{awardedInformation}}

Générez le contrat en utilisant le modèle et en remplissant les informations sur l'attributaire.`,
});

const generateContractFlow = ai.defineFlow(
  {
    name: 'generateContractFlow',
    inputSchema: GenerateContractInputSchema,
    outputSchema: GenerateContractOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
