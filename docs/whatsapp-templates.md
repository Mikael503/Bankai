# Modèles WhatsApp transactionnels — V2

Ces quatre modèles sont prêts à être soumis à Meta. Ils sont strictement transactionnels : aucun contenu promotionnel, aucune menace, aucun sujet étranger aux frais de scolarité.

Statut actuel : **à soumettre et à approuver par Meta**. Tant qu’un modèle n’est pas approuvé, l’envoi automatique correspondant est bloqué et le lien WhatsApp manuel reste disponible.

## 1. Rappel avant échéance

Nom du modèle : `before_due_fr_v1`  
Catégorie : rappel de paiement  
Variables dans l’ordre : `parent`, `ecole`, `montant`, `eleve`, `classe`, `echeance`

> Bonjour {parent}, rappel de l'école {ecole} : la tranche de {montant} FCFA pour {eleve} ({classe}) est due le {echeance}. Merci.

## 2. Rappel le jour de l’échéance

Nom du modèle : `due_day_fr_v1`  
Catégorie : rappel de paiement  
Variables dans l’ordre : `parent`, `montant`, `eleve`, `classe`, `ecole`

> Bonjour {parent}, la tranche de {montant} FCFA pour {eleve} ({classe}) est due aujourd'hui à l'école {ecole}. Merci.

## 3. Rappel de retard

Nom du modèle : `late_fr_v1`  
Catégorie : rappel de paiement  
Variables dans l’ordre : `parent`, `montant`, `eleve`, `classe`, `ecole`

> Bonjour {parent}, sauf erreur de notre part, il reste {montant} FCFA à régler pour {eleve} ({classe}) à l'école {ecole}. Merci de passer régulariser ou de nous contacter.

## 4. Reçu de paiement

Nom du modèle : `receipt_fr_v1`  
Catégorie : confirmation de transaction  
Variables dans l’ordre : `ecole`, `montant`, `date`, `eleve`, `solde`, `lien`

> École {ecole} : paiement de {montant} FCFA reçu le {date} pour {eleve}. Solde restant : {solde} FCFA. Votre reçu : {lien}. Merci.

## Règles communes

- Montants en FCFA entiers, affichés avec un espace comme séparateur de milliers.
- Dates au format jour/mois/année dans le fuseau `Africa/Porto-Novo`.
- Aucun modèle n’est utilisé sans consentement WhatsApp enregistré et non retiré.
- Un parent peut répondre `STOP`, `ARRET`, `ARRÊT` ou `DESABONNER` : le consentement est retiré immédiatement et une confirmation est envoyée.
- Une fenêtre d’envoi de 24 heures est à respecter selon les règles du prestataire ; l’application limite les envois hors de la plage 20 h – 7 h.
