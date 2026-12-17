# OTE spot (Tchéquie)

Prix spot de l'électricité tchèque (marché J+1 d'OTE), pour les offres indexées. Tchéquie uniquement, sans compte ni clé d'API : l'intégration lit les données publiques du marché OTE (un prix par quart d'heure, en EUR/MWh) et le taux de change quotidien de la CNB.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **OTE spot (Tchéquie)** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** :

- **Devise des prix** : CZK (par défaut) ou EUR, pour le prix par kWh.
- **Heures creuses par jour** : combien d'heures les moins chères de la journée forment une « période bon marché » (4 par défaut, 0 la désactive).
- **Taux EUR/CZK de secours** : utilisé seulement tant que le taux de la CNB est inaccessible.
- Bouton **Tester la connexion à OTE** : affiche le prix actuel.

## Utilisation

Créez l'appareil **OTE spot price (Czechia)** depuis la découverte. Il fournit le prix actuel par kWh dans votre devise, le prix actuel en EUR/MWh et le prix moyen du jour. Les valeurs sont rafraîchies à chaque quart d'heure et conservées dans l'historique. OTE publie les prix du lendemain vers 13 h (heure de Prague).

Ce sont les prix bruts du marché : les frais de distribution, les taxes et la marge de votre fournisseur ne sont pas inclus.

## Scènes et tableaux de bord

**Déclencheurs**

- **Prix de demain publiés** : variables `date`, `min_price`, `max_price`, `average_price`, `currency`, `cheapest_hour_start`.
- **Période bon marché commencée** : émis quand le quart d'heure en cours entre dans les heures les moins chères du jour. Filtre par moment de la journée (nuit, matin, après-midi, soirée). Variables `price`, `price_eur_mwh`, `currency`, `until`, `day_part`.

**Actions**

- **Rafraîchir les prix** : télécharge à nouveau les données. Sorties `slots_today`, `slots_tomorrow`.
- **Trouver la période la moins chère** : cherche la suite d'heures la moins chère (durée, horizon de recherche). Sorties `found`, `date`, `start`, `end`, `average_price`, `currency`.

**Widget** : **Prix spot** montre le prix actuel, le minimum, le maximum et la moyenne du jour, l'heure la moins chère à venir et la courbe des prochains prix.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-ote-spot-tchequie/issues).
