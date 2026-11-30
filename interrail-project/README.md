# Interrail Planner

Petit planificateur d'itinéraire Interrail, inspiré de l'application Rail Planner. Site statique : il suffit d'ouvrir `index.html` dans un navigateur (aucune installation, aucune dépendance à installer). Les données sont sauvegardées automatiquement dans le navigateur (localStorage).

## Fonctionnalités

- **Liste de villes ordonnée** : ajoute les étapes dans l'ordre du voyage, réordonne-les en glisser-déposer (ou avec les flèches), supprime en un clic.
- **Ville de résidence (étape 1)** : définie dans les réglages en haut (autocomplétion ou géocodage), elle apparaît en tête de l'itinéraire, sur la carte (repère 1) et comme origine du premier trajet. Elle met aussi à jour le pays de résidence. Vider le champ la retire.
- **Carte interactive** (Leaflet / OpenStreetMap) : repères numérotés dans l'ordre du voyage, itinéraire tracé entre les villes. Les repères sont déplaçables pour ajuster la position.
- **Dates d'arrivée / départ par ville** : chaque étape a une date d'arrivée et une date de départ, modifiables directement dans sa fiche. Elles sont calculées automatiquement en chaîne (départ de la ville précédente + trajet, puis durée par défaut) tant que tu ne les touches pas ; dès que tu en modifies une, elle reste fixe. Arrivée le 15 + départ le 17 = 2 jours de visite (15 et 16), le 17 étant le jour de départ. Les incohérences (arrivée avant le départ précédent, etc.) sont signalées dans le résumé.
- **Trains de nuit (règle des 19 h)** : au départ de la résidence, le trajet occupe la date de départ (le soir) et l'arrivée le lendemain matin est le premier jour de visite. En cours de voyage, le train de nuit part le **soir du dernier jour de visite** de la ville précédente (chevauchement) : aucun jour dédié au trajet. 1 seul jour de pass consommé. Exemple : nuit Paris → Vienne le 14/07, 2 j sur place → nuit le 14, visites le 15 et le 16, départ le 17.
- **Chevauchement trajet / séjour visible** : dans le calendrier, une date peut afficher une ville ET une pastille de trajet — « train de nuit » sur le dernier jour de la ville de départ (le soir), « arrivée » (ou « trajet · arrivée » pour un trajet de jour) sur le premier jour de la ville suivante. Le déroulé jour par jour montre les blocs qui se chevauchent de la même façon.
- **Trajet avec ou sans le pass** : chaque trajet est marqué « avec le pass » ou « hors pass » ; dans ce dernier cas tu saisis le prix, additionné au coût total.
- **Réservations obligatoires** : case + frais par trajet (TGV, trains en Italie/Espagne, couchettes de nuit…), non couverts par le pass ; total affiché dans le résumé et prix indiqué dans le calendrier.
- **Règle du pays de résidence** : sur un pass global, seuls 2 jours de trajets avec le pass sont autorisés dans ton pays de résidence (aller + retour). Le pays se règle en haut de page, chaque trajet peut être marqué, et un compteur X/2 avec alerte est affiché.
- **Budget hébergement / repas** : par ville, un prix €/nuit et €/jour ; le total « budget séjour » est agrégé dans le résumé et inclus dans le coût total estimé.
- **Choix du pass** : flexi (4, 5, 7, 10 ou 15 jours dans 1 mois) ou continu (15, 22 jours, 1, 2 ou 3 mois), avec prix indicatifs modifiables.
- **Décompte des jours de pass** : affiché en permanence en haut de page (jours restants, jauge d'utilisation), avec alertes si tu dépasses le pass ou la validité d'un mois.
- **Calendrier** : chaque jour du voyage est affiché et coloré (trajet pass / trajet hors pass / séjour), avec le numéro du jour (J1, J2...).
- **Déroulé du voyage** : schéma jour par jour (J1, J2–J3...) sous la carte — chaque bloc indique la date, ce qu'il se passe (trajet X → Y ou visite, jusqu'au départ final), et les étiquettes pass / hors pass + prix / train de nuit / réservation / pays de résidence.
- **Résumé** : durée totale, dates, jours de pass consommés, jours dans le pays de résidence, réservations, budget séjour, coût total estimé, avertissements.
- **Export / import JSON** pour sauvegarder ou partager un itinéraire.

## Sauvegarde

Tout ce que tu saisis est enregistré automatiquement dans le navigateur (localStorage) à chaque modification : tu peux fermer l'onglet ou le navigateur sans rien perdre. Limites : les données restent sur cette machine et ce navigateur (effacées si tu vides les données de navigation). Utilise **Exporter** pour une sauvegarde fichier ou pour transférer vers un autre navigateur (**Importer**).

## Géocodage des villes

- Une centaine de villes européennes courantes sont intégrées avec leurs coordonnées (autocomplétion).
- Pour les autres, le site interroge Nominatim (OpenStreetMap) — connexion internet requise.
- Si aucune position n'est trouvée, la ville est ajoutée quand même et un bouton « Placer sur la carte » permet de la positionner à la main.

## Notes

- La carte (tuiles OpenStreetMap + Leaflet via unpkg) nécessite une connexion internet.
- Les prix de pass sont des indicatifs 2025 (adulte, 2e classe) — vérifie-les sur interrail.eu avant d'acheter, et modifie-les dans le champ « Prix du pass ».
