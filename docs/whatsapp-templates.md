# Modèles WhatsApp transactionnels — V2

Ces quatre modèles sont soumis à Meta Cloud API (catégorie `UTILITY`, langue `fr`, paramètres positionnels) et sont strictement transactionnels : aucun contenu promotionnel, aucune menace, aucun sujet étranger aux frais de scolarité.

Statut en décembre 2026 : **soumis et en attente d’approbation (`PENDING`)** dans le compte WhatsApp Business de test. Tant qu’un modèle n’est pas approuvé, l’envoi automatique correspondant est bloqué et le lien WhatsApp manuel reste disponible. Avec `WHATSAPP_ADAPTER=meta`, l’adaptateur envoie automatiquement le modèle approuvé correspondant à la règle (`src/lib/v2/meta-templates.ts`).

## 1. Rappel avant échéance

Nom du modèle : `rappel_avant_echeance_fr_v1`  
Catégorie : `UTILITY`  
Variables dans l’ordre : `parent`, `ecole`, `montant`, `eleve`, `classe`, `echeance`

> Bonjour {{1}}, rappel de l'école {{2}} : la tranche de {{3}} FCFA pour {{4}} ({{5}}) est due le {{6}}. Merci.

Exemple Meta : `Awa`, `École Les Génies`, `15 000`, `Koffi`, `CM2`, `05/01/2027`.

## 2. Rappel le jour de l’échéance

Nom du modèle : `rappel_jour_echeance_fr_v1`  
Catégorie : `UTILITY`  
Variables dans l’ordre : `parent`, `montant`, `eleve`, `classe`, `ecole`

> Bonjour {{1}}, la tranche de {{2}} FCFA pour {{3}} ({{4}}) est due aujourd'hui à l'école {{5}}. Merci.

Exemple Meta : `Awa`, `15 000`, `Koffi`, `CM2`, `École Les Génies`.

## 3. Rappel de retard

Nom du modèle : `rappel_retard_fr_v1`  
Catégorie : `UTILITY`  
Variables dans l’ordre : `parent`, `montant`, `eleve`, `classe`, `ecole`

> Bonjour {{1}}, sauf erreur de notre part, il reste {{2}} FCFA à régler pour {{3}} ({{4}}) à l'école {{5}}. Merci de passer régulariser ou de nous contacter.

Exemple Meta : `Awa`, `15 000`, `Koffi`, `CM2`, `École Les Génies`.

## 4. Reçu de paiement

Nom du modèle : `recu_paiement_fr_v1`  
Catégorie : `UTILITY`  
Variables dans l’ordre : `ecole`, `montant`, `date`, `eleve`, `solde`, `lien`

> École {{1}} : paiement de {{2}} FCFA reçu le {{3}} pour {{4}}. Solde restant : {{5}} FCFA. Votre reçu : {{6}}. Merci.

Exemple Meta : `École Les Génies`, `15 000`, `18/12/2026`, `Koffi`, `10 000`, `https://schoolhub-bj.vercel.app/recu/demo`.

## Règles communes

- Montants en FCFA entiers, affichés avec un espace comme séparateur de milliers.
- Dates au format jour/mois/année dans le fuseau `Africa/Porto-Novo`.
- Aucun modèle n'est utilisé sans numéro valide et sans désinscription enregistrée.
- Un parent peut répondre `STOP`, `ARRET`, `ARRÊT` ou `DESABONNER` : il est désinscrit immédiatement et une confirmation est envoyée dans la fenêtre de service de 24 h.
- L’application limite les envois hors de la plage 20 h – 7 h (`Africa/Porto-Novo`).
- Hors fenêtre de service de 24 h, Meta n’accepte que les modèles approuvés ; les relances et reçus partent donc en `type: "template"`. Le texte libre (`type: "text"`) reste utilisé si aucun modèle approuvé n’est disponible (réponse à un message entrant, confirmation de désinscription).

## Limite Meta connue (Bénin `+229`)

En décembre 2026, l’ajout d’un destinataire de test béninois (`+229 01 XX XX XX XX`) échoue côté Meta : le `0` du préfixe `01` est retiré et le message part vers un numéro inexistant (`#2655011`), tandis que la saisie en 8 chiffres est refusée comme « numéro non valide ». Le numéro de test américain `+1 555 633 8601` n’est pas joignable depuis WhatsApp. Aucun premier envoi réel vers un numéro béninois n’a donc pu être testé ; la configuration (modèles, jeton, adaptateur) est prête et le premier envoi réel sera tenté dès qu’un numéro de test étranger ou un numéro école validé sera disponible.
