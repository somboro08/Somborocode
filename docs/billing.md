# Facturation Somboro Code

## Fonctionnement

- Une facture est créée uniquement à partir d'un devis accepté.
- Un devis ne peut être converti qu'une seule fois (contrainte unique sur `source_quote_id`).
- Les lignes et prix du devis sont copiés dans la facture ; le serveur recalcule les montants.
- Les montants sont stockés en entiers XOF. Le taux de taxe est saisi en pourcentage puis stocké en points de base (100 = 1 %).
- La création produit un brouillon. L'émission est une action distincte.
- À l'émission, la facture est datée côté serveur et conserve une copie des informations légales de l'émetteur (nom, adresse, e-mail, téléphone, identifiant fiscal). Elle devient visible dans l'espace client et déclenche une notification in-app et e-mail si Resend est configuré. Une modification ultérieure du profil de facturation ne réécrit pas les factures déjà émises.
- Seuls les brouillons peuvent être annulés depuis l'interface. Une facture émise nécessite un traitement comptable adapté ; elle n'est pas supprimée.
- Une facture n'est jamais marquée payée par une action manuelle de l'interface. Le statut `paid` est réservé à une future confirmation serveur signée et vérifiée d'un prestataire de paiement.

## Profil de facturation

Configurer dans Vercel (Production et Preview selon besoin) :

- `BILLING_LEGAL_NAME` : nom légal de l'émetteur.
- `BILLING_ADDRESS` : adresse de l'émetteur.
- `BILLING_EMAIL` : adresse de contact de facturation.
- `BILLING_PHONE` : téléphone facultatif.
- `BILLING_TAX_ID` : identifiant fiscal facultatif selon le statut et les obligations applicables.

Les trois premières variables sont obligatoires pour émettre une facture. Les informations de facturation doivent être vérifiées par l'entreprise avant la première émission. Le logiciel ne détermine pas le régime fiscal ni le taux applicable : le membre habilité doit saisir le taux validé pour chaque facture.

## Limites actuelles

- Aucun paiement en ligne n'est activé.
- Aucun reçu de paiement n'est généré.
- Le statut payé ne peut pas être défini dans l'interface.
- Les factures émises conservent leur identité légale d'émetteur, mais ne disposent pas encore d'un flux d'avoir/rectification ; ne pas les annuler en base directement.
- Les mentions légales et fiscales doivent être validées avant usage commercial réel.
