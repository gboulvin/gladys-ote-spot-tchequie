# OTE spot (Czechia)

Czech day-ahead spot electricity prices from OTE, for indexed (spot) tariffs. Czechia only, no account and no API key: the integration reads the public OTE market data (one price per quarter hour, in EUR/MWh) and the daily CNB exchange rate.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **OTE spot (Czechia)** and click **Install**.
3. Wait for the container to start: the integration appears in the list.

## Configuration

Open the **Configuration** tab:

- **Price currency**: CZK (default) or EUR, for the price per kWh.
- **Cheap hours per day**: how many of the cheapest hours of the day count as a "cheap period" (default 4, 0 disables it).
- **Fallback EUR/CZK rate**: used only while the CNB rate cannot be downloaded.
- **Test the OTE connection** button: shows the current price.

## Usage

Create the **OTE spot price (Czechia)** device from the discovery. It offers the current price per kWh in your currency, the current price in EUR/MWh and the average price of the day. The values are refreshed every quarter hour and kept in history. Tomorrow's prices are published by OTE around 13:00 (Prague time).

Prices are the raw market prices: distribution fees, taxes and your supplier's margin are not included.

## Scenes and dashboards

**Triggers**

- **Tomorrow's prices published**: variables `date`, `min_price`, `max_price`, `average_price`, `currency`, `cheapest_hour_start`.
- **Cheap period started**: fired when the current quarter hour enters the cheapest hours of the day. Filter by part of the day (night, morning, afternoon, evening). Variables `price`, `price_eur_mwh`, `currency`, `until`, `day_part`.

**Actions**

- **Refresh the prices**: downloads the data again. Outputs `slots_today`, `slots_tomorrow`.
- **Find the cheapest window**: finds the cheapest run of hours (duration, search horizon). Outputs `found`, `date`, `start`, `end`, `average_price`, `currency`.

**Widget**: **Spot prices** shows the current price, the minimum, maximum and average of the day, the cheapest hour ahead and the curve of the next prices.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-ote-spot-tchequie/issues).
