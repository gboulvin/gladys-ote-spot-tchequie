# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-17

### Added

- First version of the OTE spot (Tchéquie) integration, created from the Gladys JavaScript template.
- Czech day-ahead spot prices from OTE (quarter-hour resolution), as a device with the current price per kWh (CZK or EUR), the price in EUR/MWh and the day average.
- Scene triggers "Tomorrow's prices published" and "Cheap period started", scene actions "Refresh the prices" and "Find the cheapest window", and the "Spot prices" dashboard widget.
- Configuration: price currency, cheap hours per day, fallback EUR/CZK rate; "Test the OTE connection" action.
- Manifest texts and documentation in English, French, German and Spanish; `countries` set to `CZ`, `transports` to `cloud`.

### Changed

- `@gladysassistant/integration-sdk` checked against the latest release (0.16.1, already used).

### Removed

- The template's demo devices (weather station, plug, light, switch, motion sensor, camera), Open-Meteo driver, and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-ote-spot-tchequie/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-ote-spot-tchequie/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-ote-spot-tchequie/releases/tag/v1.1.0
