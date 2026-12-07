# Somboro-code — plateforme orientée clients

## Vision produit

Somboro-code est une plateforme de services numériques dont le parcours principal est destiné aux prospects et aux clients. Le site public n'est pas une simple vitrine : il doit permettre de comprendre les offres, qualifier un besoin, demander un échange, recevoir une proposition, accepter le périmètre convenu et suivre l'exécution.

Trois espaces complémentaires :

1. **Public / prospects** : découverte des services, réalisations vérifiées, FAQ, formulaire de projet sans compte obligatoire, prise de contact et suivi de demande sécurisé.
2. **Clients** : compte personnel, projets, étapes, tâches visibles, livrables, documents, échanges, devis et factures selon les fonctionnalités réellement activées.
3. **Équipe** : CRM prospects, qualification, rendez-vous, propositions, clients, projets, tâches, livrables, facturation, notifications et administration.

## Parcours cible

Découverte → demande de projet → qualification → échange → proposition/devis → accord → création du client et du projet → suivi partagé → livraison → clôture et accompagnement.

Une demande ne devient pas automatiquement un client ou un contrat. Les devis, paiements, disponibilités et délais ne doivent jamais être simulés.

## Principes non négociables

- Autorisation côté serveur pour chaque lecture ou mutation privée.
- Séparation stricte entre rôles équipe et comptes clients.
- Les données d'un client sont toujours filtrées par son identité vérifiée côté serveur.
- Aucun secret dans le navigateur ou dans le dépôt.
- Consentement explicite, minimisation des données et durée de conservation à définir.
- États de chargement, erreurs, validations et confirmations pour chaque action.
- Mobile-first, accessibilité, performances et référencement.
- Tests des règles d'accès et des parcours critiques avant mise en production.
- Aucun faux témoignage, client, portfolio, tarif, délai ou statut de paiement.

## Architecture fonctionnelle proposée

### Phase 0 — Sécurisation et fondations
- Fermer l'accès CRM à tout utilisateur qui n'est pas explicitement membre de l'équipe.
- Définir les rôles et les règles d'autorisation.
- Vérifier les migrations, tests, configuration d'authentification et variables d'environnement.
- Préparer les scénarios de test et les données de démonstration clairement identifiées.

### Phase 1 — Parcours prospect
- Pages services orientées bénéfices et cas d'usage réels.
- Formulaire de demande robuste, confirmation et référence de suivi.
- Notifications e-mail configurables et relances manuelles.
- CRM de qualification : nouveau, à examiner, échange en cours, proposition envoyée, gagné/perdu.

### Phase 2 — Espace client
- Inscription/connexion par e-mail, vérification de l'adresse et récupération de compte.
- Association contrôlée entre un compte et un client (jamais par simple adresse e-mail fournie par le navigateur).
- Vue des projets, jalons, progression, documents, livrables et conversations.
- Isolation des données par client et tests anti-accès croisé.

### Phase 3 — Opérations de l'agence
- Gestion des projets, tâches, membres, échéances et validations.
- Devis et factures avec numérotation, devise, taxes et mentions validées.
- Paiements uniquement après intégration d'un prestataire et confirmation serveur.
- Journal d'activité et notifications.

### Phase 4 — Automatisation et qualité
- E-mails transactionnels, rappels, modèles et préférences.
- Recherche, exports contrôlés et indicateurs.
- Observabilité, sauvegardes, tests E2E et procédures d'incident.

## État du dépôt au démarrage

La base existante utilise React 19, TanStack Start/Router, TypeScript, Vite, Tailwind CSS v4, Better Auth, PostgreSQL via `pg` et un fallback PGlite en environnement de prévisualisation.

Les pages publiques et formulaires de demandes de projet/rendez-vous existent déjà. Les demandes sont persistées dans `inquiries`; les notes internes sont dans `inquiry_notes`. Le parcours client authentifié, la gestion des projets clients et les fonctions de devis/facturation ne sont pas encore implémentés.

**Point de sécurité identifié :** les fonctions internes vérifiaient la connexion mais pas l'appartenance à une liste d'équipe. Cette phase ajoute une allow-list serveur explicite. Les nouveaux membres de l'équipe devront être provisionnés manuellement dans `staff_members` après création de leur compte.


## État d'implémentation — 5 décembre 2026

La fondation client, les projets, les tâches, les conversations, les devis, les documents, les notifications in-app et la file d'e-mails sont implémentés dans la branche `feat/client-first-platform-foundation`.

Le CRM prospects comprend maintenant le pipeline de qualification, l'attribution à un membre de l'équipe, les dates de relance, le motif de perte, la recherche et les filtres. La migration correspondante est `0011_inquiry_pipeline.sql`.

Le workflow GitHub Actions valide lint, build de production, TypeScript et tests. Cette validation technique ne remplace pas les essais de bout en bout avec les services externes configurés.

### Prochaines étapes fonctionnelles
- Finaliser inscription client, invitations et récupération de compte.
- Compléter le flux d’avoirs/rectification, les mentions légales et les exports comptables des factures (le cycle brouillon → émission est déjà disponible).
- Choisir et intégrer un prestataire de paiement avec confirmation serveur et webhooks idempotents ; aucun paiement ne doit être marqué payé manuellement sans preuve.
- Connecter un vrai calendrier pour la disponibilité et la confirmation des rendez-vous.
- Ajouter journal d'activité, préférences e-mail, relances planifiées et tests E2E.
- Compléter les mentions légales, coordonnées, politique de confidentialité et configuration de production.

### Dépendances externes
Les e-mails nécessitent Resend et un domaine expéditeur vérifié. Les documents nécessitent un bucket Supabase Storage privé. L'authentification, la base PostgreSQL, le premier compte staff et les variables Vercel doivent être configurés dans l'environnement cible.


La facturation est maintenant disponible depuis l'espace équipe : conversion d'un devis accepté en brouillon, calcul XOF et taxe paramétrable, émission contrôlée par le profil légal de facturation, visibilité client et notification. Les brouillons seuls peuvent être annulés. Le statut payé reste inaccessible tant qu'un prestataire de paiement et son webhook vérifié ne sont pas intégrés. Voir `docs/billing.md`.


## Durcissement de sécurité — 7 décembre 2026

Le limiteur des formulaires publics a été durci : le compteur horaire est maintenant incrémenté par une seule instruction PostgreSQL atomique, ce qui évite les courses entre requêtes simultanées. Les références publiques sont générées avec un générateur cryptographique, et les empreintes de limitation expirées sont nettoyées. La migration `0013_submission_rate_limit_hardening.sql` ajoute l'index nécessaire au nettoyage.


## Fiabilité de la facturation — 7 décembre 2026

Les factures émises conservent désormais un instantané des coordonnées légales de l'émetteur. Une modification ultérieure des variables d'environnement de facturation ne change donc pas l'identité affichée sur les factures historiques. La migration correspondante est `0014_invoice_seller_snapshot.sql`.


## Invitations clients — 7 décembre 2026

Le parcours d'invitation est implémenté dans la branche de travail. L'équipe peut envoyer une invitation à une fiche client non associée. Le jeton aléatoire n'est stocké qu'en empreinte SHA-256, expire après sept jours et ne peut être accepté qu'une seule fois par un utilisateur Better Auth dont l'adresse e-mail vérifiée correspond à l'adresse invitée. La liaison client/compte est réalisée côté serveur dans une opération atomique. L'envoi passe par Resend et nécessite `RESEND_API_KEY`, `EMAIL_FROM` et `APP_URL`. La migration est `0015_client_invitations.sql`.

La connexion reste fédérée via les fournisseurs déjà configurés ; aucun formulaire d'inscription e-mail/mot de passe n'a été ajouté.
