import React, { useState } from 'react';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, CheckCircle2, FileText, RefreshCw, Info } from 'lucide-react';
import type { Document } from '@/lib/types';

/**
 * Example showing how to integrate the StandaloneDocumentUploader
 * for adding documents to existing DAOs
 */
export function StandaloneDocumentUploadExample() {
  const [uploadedDocuments, setUploadedDocuments] = useState<Document[]>([]);
  const [showUploader, setShowUploader] = useState(false);
  
  // Example DAO ID - in real usage this would come from props or route params
  const daoId = 'example-dao-id';

  const handleDocumentAdded = (document: Document) => {
    setUploadedDocuments(prev => [...prev, document]);
    console.log('New document added:', document);
    
    // Here you could also:
    // - Refresh the parent component's document list
    // - Update a global state store
    // - Show a success notification
  };

  const handleUploadError = (error: string) => {
    console.error('Upload error:', error);
    
    // Here you could:
    // - Show error in UI
    // - Log to error tracking service
    // - Retry logic
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" />
            Ajouter des documents au DAO
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              Utilisez cette interface pour ajouter de nouveaux documents à un DAO existant.
              Cette fonctionnalité utilise l'endpoint C# /documents/upload pour téléverser
              des documents directement sur des DAOs déjà créés.
            </AlertDescription>
          </Alert>
          
          <div className="flex justify-between items-center">
            <div className="space-y-1">
              <p className="text-sm font-medium">DAO ID: <code className="bg-muted px-2 py-1 rounded">{daoId}</code></p>
              <p className="text-sm text-muted-foreground">
                {uploadedDocuments.length} document{uploadedDocuments.length !== 1 ? 's' : ''} téléversé{uploadedDocuments.length !== 1 ? 's' : ''}
              </p>
            </div>
            <Button 
              onClick={() => setShowUploader(!showUploader)}
              variant={showUploader ? 'outline' : 'default'}
            >
              {showUploader ? 'Masquer' : 'Ajouter des documents'}
            </Button>
          </div>
          
          {showUploader && (
            <>
              <Separator />
              <StandaloneDocumentUploader
                daoId={daoId}
                onDocumentAdded={handleDocumentAdded}
                onError={handleUploadError}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Display uploaded documents */}
      {uploadedDocuments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              Documents récemment ajoutés
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {uploadedDocuments.map((doc, index) => (
                <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">{doc.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline">{doc.category}</Badge>
                        <span className="text-sm text-muted-foreground">
                          {doc.size ? `${Math.round(doc.size / 1024)} KB` : 'Taille inconnue'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-sm text-green-600 font-medium">
                    ✓ Téléversé
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/**
 * Integration pattern for existing DAO pages
 * This shows how to add the uploader to an existing DAO detail page
 */
export function DaoPageWithStandaloneUploader({ daoId }: { daoId: string }) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [showAddDocuments, setShowAddDocuments] = useState(false);

  const handleDocumentAdded = (newDocument: Document) => {
    // Add to existing documents list
    setDocuments(prev => [...prev, newDocument]);
    
    // Optionally hide the uploader after successful upload
    // setShowAddDocuments(false);
  };

  return (
    <div className="space-y-6">
      {/* Existing DAO content */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Documents du DAO</CardTitle>
          <Button 
            onClick={() => setShowAddDocuments(!showAddDocuments)}
            size="sm"
          >
            {showAddDocuments ? 'Annuler' : 'Ajouter des documents'}
          </Button>
        </CardHeader>
        <CardContent>
          {/* Existing documents list - no category editing allowed */}
          {documents.length === 0 ? (
            <p className="text-muted-foreground">Aucun document attaché.</p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground mb-2">
                Documents existants (catégorie non modifiable):
              </p>
              {documents.map((doc, index) => (
                <div key={index} className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
                  <div className="flex items-center gap-3">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="font-medium">{doc.name}</p>
                      <p className="text-sm text-muted-foreground">
                        Catégorie: {doc.category} • Taille: {doc.size ? `${Math.round(doc.size / 1024)} KB` : 'Inconnue'}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary">{doc.category}</Badge>
                </div>
              ))}
            </div>
          )}
          
          {/* Standalone uploader - category selection only for new uploads */}
          {showAddDocuments && (
            <>
              <Separator className="my-4" />
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-blue-600">
                  <Info className="h-4 w-4" />
                  <span>Vous pouvez choisir la catégorie uniquement pour les nouveaux documents à téléverser</span>
                </div>
                <StandaloneDocumentUploader
                  daoId={daoId}
                  onDocumentAdded={handleDocumentAdded}
                  onError={(error) => console.error(error)}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Advanced integration example with enhanced features
 * Shows how to integrate with existing document management systems
 */
export function AdvancedStandaloneUploadIntegration({
  daoId,
  existingDocuments = [],
  onDocumentsUpdate,
}: {
  daoId: string;
  existingDocuments?: Document[];
  onDocumentsUpdate?: (documents: Document[]) => void;
}) {
  const [allDocuments, setAllDocuments] = useState<Document[]>(existingDocuments);
  const [uploadMode, setUploadMode] = useState<'simple' | 'advanced'>('simple');
  const [uploadStats, setUploadStats] = useState({
    totalUploaded: 0,
    totalSize: 0,
    lastUploadTime: null as Date | null,
  });

  const handleDocumentAdded = (newDocument: Document) => {
    const updatedDocuments = [...allDocuments, newDocument];
    setAllDocuments(updatedDocuments);
    
    // Update statistics
    setUploadStats(prev => ({
      totalUploaded: prev.totalUploaded + 1,
      totalSize: prev.totalSize + (newDocument.size || 0),
      lastUploadTime: new Date(),
    }));
    
    // Notify parent component
    onDocumentsUpdate?.(updatedDocuments);
  };

  const handleUploadError = (error: string) => {
    console.error('Advanced upload error:', error);
    // Could implement more sophisticated error handling here
  };

  const clearAllDocuments = () => {
    setAllDocuments([]);
    setUploadStats({ totalUploaded: 0, totalSize: 0, lastUploadTime: null });
    onDocumentsUpdate?.([]);
  };

  return (
    <div className="space-y-6">
      {/* Upload Statistics */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Statistiques de téléversement</span>
            <div className="flex gap-2">
              <Button
                variant={uploadMode === 'simple' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setUploadMode('simple')}
              >
                Simple
              </Button>
              <Button
                variant={uploadMode === 'advanced' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setUploadMode('advanced')}
              >
                Avancé
              </Button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-3 border rounded-lg">
              <div className="text-2xl font-bold text-blue-600">{uploadStats.totalUploaded}</div>
              <div className="text-sm text-muted-foreground">Documents</div>
            </div>
            <div className="text-center p-3 border rounded-lg">
              <div className="text-2xl font-bold text-green-600">
                {Math.round(uploadStats.totalSize / 1024)}KB
              </div>
              <div className="text-sm text-muted-foreground">Taille totale</div>
            </div>
            <div className="text-center p-3 border rounded-lg">
              <div className="text-2xl font-bold text-purple-600">{allDocuments.length}</div>
              <div className="text-sm text-muted-foreground">Total</div>
            </div>
            <div className="text-center p-3 border rounded-lg">
              <div className="text-sm font-medium">
                {uploadStats.lastUploadTime?.toLocaleTimeString() || 'N/A'}
              </div>
              <div className="text-sm text-muted-foreground">Dernier upload</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Document Upload Interface */}
      <Card>
        <CardHeader>
          <CardTitle>Interface de téléversement {uploadMode === 'advanced' ? 'avancée' : 'simple'}</CardTitle>
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">
              Mode {uploadMode} actif pour le DAO: <code className="bg-muted px-2 py-1 rounded">{daoId}</code>
            </p>
            {allDocuments.length > 0 && (
              <Button variant="outline" size="sm" onClick={clearAllDocuments}>
                Vider la liste
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <StandaloneDocumentUploader
            daoId={daoId}
            onDocumentAdded={handleDocumentAdded}
            onError={handleUploadError}
          />
        </CardContent>
      </Card>

      {/* All Documents Display */}
      {allDocuments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Tous les documents ({allDocuments.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {allDocuments.map((doc, index) => (
                <div 
                  key={`${doc.id || doc.name}-${index}`} 
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="font-medium">{doc.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline">{doc.category}</Badge>
                        <span className="text-sm text-muted-foreground">
                          {doc.size ? `${Math.round(doc.size / 1024)} KB` : 'Taille inconnue'}
                        </span>
                        {doc.id && (
                          <Badge variant="secondary" className="text-xs">
                            ID: {doc.id.slice(0, 8)}...
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.id ? (
                      <Badge variant="default" className="text-xs">
                        ✓ Sauvegardé
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">
                        Local
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}