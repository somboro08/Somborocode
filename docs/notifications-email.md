# E-mails de notification

Somboro Code conserve les notifications dans l'application et place les e-mails correspondants dans une file PostgreSQL appelée notification_email_outbox. L'envoi utilise l'API HTTP de Resend, sans exposer de clé dans le navigateur.

## Variables à configurer dans Vercel

Définir ces variables dans les environnements Production et Preview selon le besoin :

- RESEND_API_KEY : clé API Resend (secret).
- EMAIL_FROM : expéditeur autorisé par Resend, par exemple Somboro Code <notifications@votre-domaine.tld>. Le domaine doit être vérifié dans Resend.
- APP_URL : URL publique de l'application, sans slash final (utilisée pour les liens des e-mails).
- CRON_SECRET : secret aléatoire long utilisé pour protéger le worker planifié.

Ne jamais mettre ces valeurs dans le code client ni les committer.

## Livraison et reprises

- L'application tente l'envoi dès qu'une notification est créée.
- Les échecs restent dans la file et sont réessayés avec un délai exponentiel (5 min, 10 min, 20 min, etc., plafonné à 6 h).
- Après 8 échecs, le message passe en état dead et nécessite une intervention.
- Le worker traite au maximum 5 messages par exécution, en parallèle avec une limite fixe, avec verrouillage pour éviter deux traitements simultanés.
- La clé d'idempotence envoyée à Resend réduit le risque de doublons si une requête aboutit côté fournisseur mais que la mise à jour locale échoue.

## Worker planifié

Vercel appelle GET /api/cron/notification-emails avec Authorization: Bearer <CRON_SECRET>. Le planning est déclaré dans vercel.json à 09:00 UTC une fois par jour, valeur compatible avec le plan Hobby. Sur un plan Vercel Pro ou Enterprise, il est possible de passer à */5 * * * * pour accélérer les reprises. Les Cron Jobs Vercel utilisent UTC et le worker doit être déployé en Production pour que Vercel l'appelle automatiquement.

Le worker est également protégé par le secret en dehors de Vercel. APP_URL doit être une URL HTTPS publique (HTTP est accepté uniquement sur localhost en développement) ; les liens d'action sont construits depuis cette origine validée. Pour vérifier manuellement, appeler l'URL de Production avec le même en-tête Authorization.

## Vérifications à effectuer après configuration

1. Vérifier le domaine expéditeur dans Resend.
2. Ajouter les quatre variables dans Vercel puis redéployer.
3. Déclencher une notification réelle et vérifier la réception.
4. Vérifier dans les logs Vercel les éventuels échecs et dans PostgreSQL les états pending, sent ou dead.


## Invitations d'accès client

Le même expéditeur Resend est utilisé pour les invitations. Le lien contient un jeton aléatoire à usage unique, stocké uniquement sous forme de hash SHA-256 et valable sept jours. L'acceptation exige une session authentifiée avec une adresse e-mail vérifiée correspondant à l'adresse invitée. Une nouvelle invitation révoque la précédente encore en attente.
