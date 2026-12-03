# Document IFU - Reçu Fiscal Schoolhub

## Introduction
Ce document sert de **receufficiel fiscal** pour les paiements de licence et de maintenance effectués via l'application Schoolhub auprès d'écoles privées du Bénin. Il est conforme aux standards de traçabilité financière et peut être édité en PDF après chaque transaction réussie.

---

## 1. Informations de l'École

| Champ | Valeur (à compléter) |
|-------|----------------------|
| **Nom de l'école** | Ex: Schoolhub Private School |
| **Directeur/trice** | M. / Mme [Nom complet] |
| **Ville** | Bénin (ex: Cotonou, Porto-Novo, etc.) |
| **Téléphone** | [Numéro de téléphone de l'école] |
| **E-mail** | [contact@école.bj] |

---

## 2. Informations du Paiement

| Champ | Valeur |
|-------|--------|
| **Type de paiement** | Licence annuelle / Maintenance annuelle |
| **Année scolaire** | 2026-2027 (ou année en cours) |
| **Montant Licence** | **100 000 FCFA** (paiement unique) |
| **Montant Maintenance** | **30 000 FCFA** (à partir de la 2e année) |
| **Date du paiement** | [Date du jour, format JJ/MM/AAAA] |
| **Référence transaction** | REF-YYYYMMDD-NNN (ex: REF-20261203-001) |
| **Mode de paiement** | Fedapay / Mock / Autre |
| **Identifiant plateforme** | ID école: [ID Supabase] |

---

## 3. Informations du Payeur (Parent/Directeur)

| Champ | Valeur (à compléter) |
|-------|----------------------|
| **Nom / Raison sociale** | [Nom complet] |
| **Adresse** | [Adresse complète] |
| **Téléphone** | [Numéro de téléphone] |
| **E-mail** | [adresse e-mail] |
| **Reçu signé par** | _______________________ (signature) |

---

## 4. Détail des Montants (Optionnel)

| Libellé | Montant (FCFA) |
|---------|----------------|
| Licence unique (1ère année) | 100 000 |
| Maintenance annuelle (2e année +) | 30 000 |
| **Total réglé** | **130 000** (si licence + maintenance) |
| **Règlement effectué le** | [Date] |

---

## 5. mentions légales

> **Ce reçu est établi par Schoolhub** pour le compte des écoles privées agréées du Bénin.<br/>
> Il vaut justificatif de paiement pour la gestion comptable de l'école et peut être présenté aux fins de contrôle fiscal.<br/>
> En cas de non-paiement de la maintenance la deuxième année, la licence repasse en mode lecture seule après 60 jours de conservation des données, conformément à la politique de conservation Schoolhub.<br/><br/>
> **Contact Schoolhub :**<br/>
> 📧 schoolhub10@gmail.com<br/>
> 📞 +229 90 123 45 67<br/>
> 🌐 www.schoolhub.bj<br/><br/>
> © 2026 Schoolhub. Tous droits réservés.

---

## Génération du PDF

Ce document peut être transformé en PDF après chaque paiement réussi via l'API Schoolhub. Les champs entre crochets `[...]` doivent être remplis dynamiquement :

- `[Date du jour]` → date du jour au format français
- `[REF-YYYYMMDD-NNN]` → référence unique générée par le système
- `[Nom de l'école]`, `[Directeur/trice]`, etc. → depuis la base école de l'école

**Exemple de commande de génération :**
```bash
# Exemple (à intégrer dans le backend Node/Python)
pandoc ifu-recu-fiscal.md -o Schoolhub_Recu_20261203.pdf \
  --variable date:"03/12/2026" \
  --variable reference:"REF-20261203-001" \
  --variable école:"Schoolhub Private School" \
  --variable directeur:"M. Jean Dupont" \
  --variable montant:"100 000 FCFA" \
  --variable email:"schoolhub10@gmail.com"
```

---

## Personnalisation

- **En-tête** : Remplacer "SCHOOLHUB" par le nom de votre école si l'application est white-label.
- **Couleurs** : La charte graphique Schoolhub utilise le bleu `#087AB7` (voir `src/lib/v2/email-templates.ts`).
- **Logo** : Insérer le logo de l'école en haut à gauche du PDF (optionnelle).