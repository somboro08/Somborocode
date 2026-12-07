# Somboro Code — checklist de mise en production

Ce document sépare les éléments déjà présents dans le dépôt des opérations qui nécessitent les comptes, identifiants ou décisions du propriétaire du service. Ne pas annoncer une fonctionnalité comme active avant son test réel.

## 1. Base de données et authentification

- [ ] Vérifier que le projet PostgreSQL de production est sauvegardé et que `DATABASE_URL` pointe vers la bonne base.
- [ ] Vérifier que le déploiement exécute `npm run build`, qui applique les migrations via `npm run db:migrate`.
- [ ] Confirmer que les migrations `0001_auth.sql` à `0015_client_invitations.sql` sont appliquées.
- [ ] Vérifier que l'authentification de production est activée par l'environnement de déploiement (`VITE_AUTH_ENABLED=true`) et que Better Auth reçoit son URL et son secret propres à l'application.
- [ ] Vérifier la configuration du client OAuth Grok/Google/X injectée par la plateforme. Ne jamais placer ces secrets dans le code ou dans des variables `VITE_*`.
- [ ] Créer le premier compte équipe via le flux de connexion réel, récupérer son identifiant Better Auth puis l'ajouter à `staff_members` avec le rôle `owner`.
- [ ] Tester qu'un compte client connecté ne peut pas accéder aux pages ni aux fonctions de l'équipe.

Les formulaires publics et le suivi de demande utilisent une limite de débit par adresse réseau, mise à jour atomiquement en base pour éviter les dépassements lors de requêtes concurrentes. Les anciennes empreintes sont purgées après expiration.

## 2. Documents clients — Supabase Storage

- [ ] Créer le bucket `project-documents` dans Supabase Storage.
- [ ] Le laisser **privé** ; les téléchargements passent par des URL signées temporaires.
- [ ] Définir dans l'environnement serveur Vercel `SUPABASE_URL` et `SUPABASE_SECRET_KEY`.
- [ ] Tester un téléversement, un téléchargement autorisé, un accès depuis un autre compte client et une suppression.

La clé Supabase est une clé serveur sensible : elle ne doit jamais être préfixée par `VITE_`, exposée au navigateur ou commitée.

## 3. E-mails transactionnels — Resend

- [ ] Vérifier un domaine expéditeur dans Resend et publier les enregistrements DNS demandés.
- [ ] Ajouter dans Vercel : `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` et `CRON_SECRET`.
- [ ] Utiliser une URL publique HTTPS dans `APP_URL`, sans chemin final.
- [ ] Vérifier que le Cron Job Vercel est déployé en Production et que son appel est authentifié.
- [ ] Envoyer un message réel à un compte client vérifié et confirmer sa réception.
- [ ] Vérifier un échec contrôlé, la conservation dans l'outbox puis la reprise du message.

Le planning actuel est quotidien à 09:00 UTC pour rester compatible avec Vercel Hobby. Sur ce plan, une reprise après échec peut donc attendre le prochain passage du cron. Une fréquence plus rapprochée nécessite un plan et une configuration Vercel qui l'autorisent.

## 4. Facturation

- [ ] Ajouter `BILLING_LEGAL_NAME`, `BILLING_ADDRESS` et `BILLING_EMAIL`.
- [ ] Ajouter si nécessaire `BILLING_PHONE` et `BILLING_TAX_ID`.
- [ ] Faire valider le régime fiscal et les taux applicables avant de créer des factures réelles.
- [ ] Vérifier sur une facture de test que les coordonnées légales de l'émetteur sont figées à l'émission.
- [ ] Tester le cycle devis accepté → brouillon de facture → émission → consultation et impression côté client.
- [ ] Ne jamais marquer une facture comme payée manuellement sur la seule base d'une capture ou d'une déclaration client.

Les invitations client nécessitent les mêmes variables Resend (`RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`) que les notifications e-mail. Chaque lien est à usage unique, expire après 7 jours et n'est accepté que par une session dont l'adresse e-mail est vérifiée et correspond exactement à l'invitation.\n\nLes paiements en ligne ne sont pas activés. Il faut choisir le prestataire, vérifier ses conditions locales et implémenter son webhook signé avant de considérer un paiement comme confirmé.

## 5. Informations publiques et conformité

Compléter puis faire vérifier les pages légales avant l'ouverture publique :

- [ ] Identité exacte de l'éditeur, forme juridique et adresse.
- [ ] Numéro d'immatriculation si applicable.
- [ ] Responsable de publication et coordonnées de contact.
- [ ] Hébergeur et informations requises par la juridiction applicable.
- [ ] Durée de conservation des demandes et procédure de rectification/suppression.
- [ ] Vérifier les textes de confidentialité et conditions avec une personne compétente en droit local.

Ne pas remplacer les champs à compléter par des informations inventées.

## 6. Scénario de recette avant ouverture

Utiliser des comptes et données de test clairement identifiés.

1. Envoyer une demande depuis le site public et vérifier qu'elle apparaît dans le CRM avec sa référence.
2. Se connecter comme membre autorisé, attribuer la demande, ajouter une note et définir une relance.
3. Créer un compte client réel via le mode de connexion activé, puis associer son e-mail vérifié à une fiche client.
4. Créer un projet, publier une actualité et une tâche visible ; vérifier que le client ne voit aucune donnée interne.
5. Échanger un message et vérifier les notifications dans les deux espaces.
6. Partager un document et vérifier les droits d'accès.
7. Créer un devis, le transmettre, l'accepter depuis le compte client puis créer et émettre la facture.
8. Vérifier les e-mails, les liens, les journaux et les erreurs.
9. Refaire les essais d'accès croisé avec un deuxième compte client.
10. Vérifier l'affichage mobile, les pages 404, les formulaires et les liens de navigation.

## 7. Éléments qui restent à développer ou à décider

- Récupération de compte et parcours d'assistance si le client perd l'accès à son fournisseur d'identité.\n- Historique et renvoi des invitations depuis le CRM (l'envoi et l'acceptation sécurisés sont déjà implémentés).
- Paiement en ligne et confirmation par webhook du prestataire choisi.
- Avoirs, rectifications et annulation encadrée des factures émises.
- Tests navigateur de bout en bout exécutés contre l'environnement de préproduction.
- Politique de sauvegarde, supervision et procédure de restauration.

La plateforme dispose déjà des parcours de demande, CRM, projets, espace client, conversations, devis, factures, documents et notifications. Cette liste distingue volontairement les capacités codées des intégrations qui ne peuvent être validées qu'avec les accès de production.
