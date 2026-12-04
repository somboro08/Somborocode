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
